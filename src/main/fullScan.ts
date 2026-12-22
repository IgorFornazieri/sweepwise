// Varredura completa: percorre discos inteiros (C:, D:...) procurando
// 1) caches conhecidos do catálogo;
// 2) restos de projetos parados (node_modules, Library do Unity, .godot);
// 3) instaladores antigos na pasta Downloads;
// 4) pastas grandes em que nada mudou há meses.
import { fsp } from './fs'
import { basename, extname, join } from 'node:path'
import type { FullScanOptions, FullScanProgress, ScanItem } from '../shared/types'
import { describeAge, isInsidePath, isProtectedPath, normalizePath, staleCutoff, type SystemFolders } from '../shared/rules'
import { DOWNLOAD_EXTENSIONS, DOWNLOAD_TEXT, LEFTOVER_TEXT, type LeftoverType } from '../shared/catalog'
import { appError } from '../shared/errors'
import { diskBytes, fileActivity, isProjectRoot, leftoverType, measureFolder, scanCaches, staleItem, type FolderStats, type FoundCache } from './scanner'
import { makeBlocker } from './skipRules'

const MB = 1024 * 1024

/** Tamanhos mínimos para algo virar sugestão (os testes usam valores menores). */
export interface Thresholds {
  cache: number
  leftover: number
  download: number
}

const DEFAULT_THRESHOLDS: Thresholds = { cache: 1 * MB, leftover: 50 * MB, download: 20 * MB }

export interface FullScanDeps {
  sys: SystemFolders
  caches: FoundCache[]
  downloadsDir: string | null
  signal: AbortSignal
  onProgress: (p: FullScanProgress) => void
  now?: number
  thresholds?: Thresholds
}

interface DirResult {
  size: number
  files: number
  /** Data do arquivo ou pasta mais nova, sem contar os restos (node_modules etc.). */
  activity: number
  stale: ScanItem[]
  /**
   * Algo aqui dentro foi pulado ou não pôde ser lido. A pasta não vira
   * sugestão, nem os restos do projeto dela: levariam junto o que não foi olhado.
   */
  incomplete: boolean
  /** Restos de dentro de um projeto, esperando a raiz do projeto decidir. */
  pending: ScanItem[]
  /** Tem algum .exe lá dentro (pode ser um programa portátil). */
  hasExe: boolean
}

const UNREADABLE: DirResult = { size: 0, files: 0, activity: 0, stale: [], incomplete: true, pending: [], hasExe: false }

/** O item de um resto de projeto (node_modules, Library, .godot). */
export function leftoverItem(type: LeftoverType, path: string, projectName: string, s: FolderStats): ScanItem {
  const text = LEFTOVER_TEXT[type]
  return {
    id: path,
    kind: 'leftover',
    label: `${text.label} de ${projectName}`,
    path,
    sizeBytes: s.sizeBytes,
    fileCount: s.fileCount,
    lastModified: s.newestMtime,
    // Nada se perde, mas volta só com um passo (npm install) ou uma reimportação demorada.
    safety: 'caution',
    whatIs: text.whatIs,
    ifDeleted: text.ifDeleted
  }
}

/** Instaladores e arquivos compactados antigos na pasta Downloads (só a pasta, sem subpastas). */
export async function scanDownloads(dir: string, cutoff: number, minBytes: number, now: number): Promise<ScanItem[]> {
  const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => [])
  const items: ScanItem[] = []
  for (const e of entries) {
    if (!e.isFile() || !DOWNLOAD_EXTENSIONS.includes(extname(e.name).toLowerCase())) continue
    const full = join(dir, e.name)
    const info = await fsp.lstat(full).catch(() => null)
    if (!info) continue
    const when = fileActivity(info)
    const bytes = diskBytes(info)
    if (bytes < minBytes || when >= cutoff) continue
    items.push({
      id: full,
      kind: 'download',
      label: e.name,
      path: full,
      sizeBytes: bytes,
      fileCount: 1,
      lastModified: when,
      safety: 'decide',
      whatIs: DOWNLOAD_TEXT.whatIs(describeAge(when, now)),
      ifDeleted: DOWNLOAD_TEXT.ifDeleted,
      guard: { root: full, newest: when, skipLeftovers: false }
    })
  }
  return items
}

export async function fullScan(opts: FullScanOptions, deps: FullScanDeps): Promise<ScanItem[]> {
  const now = deps.now ?? Date.now()
  const min = deps.thresholds ?? DEFAULT_THRESHOLDS
  const started = Date.now()
  const cutoff = staleCutoff(now, opts.months)
  const progress: FullScanProgress = { phase: 'caches', currentPath: '', files: 0, bytes: 0, found: 0, elapsedMs: 0 }
  let lastSent = 0

  function report(path: string, force = false) {
    progress.currentPath = path
    progress.elapsedMs = Date.now() - started
    if (force || Date.now() - lastSent > 200) {
      lastSent = Date.now()
      deps.onProgress({ ...progress })
    }
  }

  function checkCancel() {
    if (deps.signal.aborted) throw appError('cancelled')
  }

  /** Só o que está nos discos marcados na tela. */
  const onChosenDrives = (path: string) => opts.roots.some((root) => isInsidePath(path, root))

  // 1) Caches do catálogo
  report('Caches conhecidos', true)
  const caches = (await scanCaches(deps.caches.filter((c) => onChosenDrives(c.path)), deps.signal)).filter(
    (c) => c.sizeBytes >= min.cache
  )
  checkCancel()
  progress.found += caches.length
  const blocked = makeBlocker(deps.sys, new Set(deps.caches.map((c) => normalizePath(c.path))))

  // 2 e 4) Discos
  const leftovers: ScanItem[] = []
  const staleFound: ScanItem[] = []
  progress.phase = 'disk'

  /**
   * Sugere os restos (node_modules, Library, .godot) de um projeto se ele
   * inteiro está parado e foi lido por completo. A limpeza confere de novo
   * antes de mandar para a Lixeira (changeGuard.ts).
   */
  function suggestLeftoversIfIdle(found: ScanItem[], projectRoot: string, activity: number, incomplete: boolean) {
    if (found.length === 0 || incomplete || activity >= cutoff) return
    for (const item of found) {
      leftovers.push({ ...item, guard: { root: projectRoot, newest: activity, skipLeftovers: true } })
    }
    progress.found += found.length
  }

  /** `inProject`: uma pasta de cima é a raiz de um projeto (git ou monorepo). */
  async function visit(dir: string, depth: number, inProject: boolean): Promise<DirResult> {
    checkCancel()
    let entries
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return UNREADABLE
    }
    const names = new Set(entries.map((e) => e.name.toLowerCase()))
    // O projeto mais de fora é quem decide: um submódulo ou um pacote de
    // monorepo não decide sozinho.
    const projectRoot = !inProject && (await isProjectRoot(dir, names, deps.sys))
    let size = 0
    let files = 0
    let activity = 0
    let incomplete = false
    let hasExe = false

    // A data da própria pasta conta (muda quando algo entra ou sai dela).
    if (depth > 0) {
      const self = await fsp.lstat(dir).catch(() => null)
      if (self) activity = fileActivity(self)
      else incomplete = true
    }

    // Arquivos desta pasta: lê em lotes de 64 ao mesmo tempo.
    const fileEntries = entries.filter((e) => e.isFile())
    if (fileEntries.some((e) => e.name.toLowerCase().endsWith('.exe'))) hasExe = true
    for (let i = 0; i < fileEntries.length; i += 64) {
      const batch = fileEntries.slice(i, i + 64)
      const infos = await Promise.all(batch.map((e) => fsp.lstat(join(dir, e.name)).catch(() => null)))
      for (const info of infos) {
        if (!info) {
          incomplete = true
          continue
        }
        size += diskBytes(info)
        files++
        activity = Math.max(activity, fileActivity(info))
      }
    }
    progress.files += files
    progress.bytes += size
    report(dir)

    const stale: ScanItem[] = []
    const found: ScanItem[] = [] // restos desta pasta e os que subiram das de dentro
    for (const e of entries) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue
      const full = join(dir, e.name)
      if (blocked(full, e.name, basename(dir))) {
        incomplete = true
        continue
      }

      // Resto de projeto: conta no tamanho, mas não na data (nem a pasta dele).
      const type = leftoverType(e.name, names)
      if (type) {
        const s = await measureFolder(full, { signal: deps.signal })
        size += s.sizeBytes
        files += s.fileCount
        progress.files += s.fileCount
        progress.bytes += s.sizeBytes
        if (!s.incomplete && s.sizeBytes >= min.leftover) found.push(leftoverItem(type, full, basename(dir), s))
        continue
      }

      const r = await visit(full, depth + 1, inProject || projectRoot)
      size += r.size
      files += r.files
      activity = Math.max(activity, r.activity)
      stale.push(...r.stale)
      found.push(...r.pending)
      if (r.incomplete) incomplete = true
      if (r.hasExe) hasExe = true
    }

    // Quem decide se os restos podem ir embora é a raiz do projeto: um
    // frontend\node_modules parado não sai se o backend do mesmo projeto
    // mudou ontem. Fora de um projeto, decide a pasta onde o resto está.
    const pending = inProject ? found : []
    if (!inProject) suggestLeftoversIfIdle(found, dir, activity, incomplete)

    // Esta pasta inteira está parada e é grande? Ela substitui as de dentro.
    // Dentro de um projeto nada vira sugestão sozinho: apagar o .git ou parte
    // dos Assets estraga o projeto. O projeto pode aparecer inteiro, e os
    // restos dele (node_modules...) à parte.
    const isStaleHere =
      depth >= 1 &&
      !inProject &&
      !incomplete &&
      size >= opts.minBytes &&
      activity > 0 &&
      activity < cutoff &&
      !isProtectedPath(dir, deps.sys)
    if (isStaleHere) {
      // Uma sugestão no lugar das que estavam dentro dela.
      progress.found += 1
      progress.found -= stale.length
      const item = staleItem(dir, { sizeBytes: size, fileCount: files, newestMtime: activity, hasExe }, now)
      return { size, files, activity, stale: [item], incomplete, pending, hasExe }
    }
    return { size, files, activity, stale, incomplete, pending, hasExe }
  }

  for (const root of opts.roots) {
    report(root, true)
    const r = await visit(root, 0, false)
    staleFound.push(...r.stale)
  }

  // 3) Downloads antigos
  progress.phase = 'downloads'
  let downloads: ScanItem[] = []
  if (deps.downloadsDir && onChosenDrives(deps.downloadsDir)) {
    report(deps.downloadsDir, true)
    downloads = await scanDownloads(deps.downloadsDir, cutoff, min.download, now)
  }

  checkCancel()
  const bySize = (a: ScanItem, b: ScanItem) => b.sizeBytes - a.sizeBytes
  return [...caches, ...leftovers.sort(bySize), ...downloads.sort(bySize), ...staleFound.sort(bySize)]
}
