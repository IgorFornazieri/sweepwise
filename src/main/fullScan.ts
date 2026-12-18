// Varredura completa: percorre discos inteiros (C:, D:...) procurando
// 1) caches conhecidos do catálogo;
// 2) restos de projetos parados (node_modules, Library do Unity, .godot);
// 3) instaladores antigos na pasta Downloads;
// 4) pastas grandes em que nada mudou há meses.
import { fsp } from './fs'
import { basename, extname, join } from 'node:path'
import type { FullScanOptions, FullScanProgress, ScanItem } from '../shared/types'
import { describeAge, isInsidePath, isProtectedPath, normalizePath, staleCutoff, type SystemFolders } from '../shared/rules'
import { DOWNLOAD_EXTENSIONS, DOWNLOAD_TEXT, LEFTOVER_TEXT } from '../shared/catalog'
import { CancelledError, fileActivity, leftoverType, measureFolder, scanCaches, staleItem, type FoundCache } from './scanner'

export { CancelledError }

/**
 * Pastas em que a varredura nem entra: sistema, programas, jogos gerenciados
 * por lojas e pastas de extensões de editores. A pasta que contém uma delas
 * também não vira sugestão, porque iria junto para a Lixeira.
 */
const SKIP_NAMES = new Set([
  'windows',
  'program files',
  'program files (x86)',
  'programdata',
  'system volume information',
  'recovery',
  'config.msi',
  'msocache',
  'perflogs',
  'windowsapps',
  'wpsystem',
  'appdata', // os caches de dentro dela já vêm do catálogo
  'steamapps', // jogos da Steam: desinstale pela Steam, não apagando a pasta
  'steamlibrary',
  'epic games',
  'riot games',
  'gog games',
  'gog galaxy',
  'xboxgames',
  'ea games',
  'ubisoft game launcher',
  '.p2' // plugins do Eclipse
])

/** Pastas de editores cujas extensões trazem node_modules e package.json próprios. */
const EDITOR_DIRS = new Set(['.vscode', '.vscode-insiders', '.cursor', '.windsurf'])

function shouldSkip(name: string, parentName: string): boolean {
  const n = name.toLowerCase()
  if (n === 'extensions' && EDITOR_DIRS.has(parentName.toLowerCase())) return true
  return SKIP_NAMES.has(n) || n.startsWith('$') || n.startsWith('onedrive')
}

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
  /** Data do arquivo mais novo, sem contar os restos (node_modules etc.). */
  activity: number
  stale: ScanItem[]
  /**
   * Algo aqui dentro foi pulado ou não pôde ser lido. A pasta não vira
   * sugestão, porque levaria junto o que não foi olhado.
   */
  incomplete: boolean
  /** Restos de dentro de um repositório git, esperando a raiz do projeto decidir. */
  pending: ScanItem[]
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
    if (deps.signal.aborted) throw new CancelledError()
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
  const cachePaths = new Set(deps.caches.map((c) => normalizePath(c.path)))
  const noTouch = new Set((deps.sys.noTouch ?? []).map(normalizePath))

  // 2 e 4) Discos
  const leftovers: ScanItem[] = []
  const staleFound: ScanItem[] = []
  progress.phase = 'disk'

  /** Os restos de um projeto parado podem ir embora sem medo. */
  function decide(found: ScanItem[], projectRoot: string, activity: number) {
    if (found.length === 0 || activity >= cutoff) return
    for (const item of found) {
      leftovers.push({ ...item, guard: { root: projectRoot, newest: activity, skipLeftovers: true } })
    }
    progress.found += found.length
  }

  /** `inRepo`: alguma pasta de cima tem .git (é um projeto). */
  async function visit(dir: string, depth: number, inRepo: boolean): Promise<DirResult> {
    checkCancel()
    let entries
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return { size: 0, files: 0, activity: 0, stale: [], incomplete: true, pending: [] }
    }
    const names = new Set(entries.map((e) => e.name.toLowerCase()))
    const isRepoRoot = names.has('.git')
    let size = 0
    let files = 0
    let activity = 0
    let incomplete = false

    // Arquivos desta pasta: lê em lotes de 64 ao mesmo tempo.
    const fileEntries = entries.filter((e) => e.isFile())
    for (let i = 0; i < fileEntries.length; i += 64) {
      const batch = fileEntries.slice(i, i + 64)
      const infos = await Promise.all(batch.map((e) => fsp.lstat(join(dir, e.name)).catch(() => null)))
      for (const info of infos) {
        if (!info) {
          incomplete = true
          continue
        }
        size += info.size
        files++
        activity = Math.max(activity, fileActivity(info))
      }
    }
    progress.files += files
    progress.bytes += size
    report(dir)

    const stale: ScanItem[] = []
    const leftoversHere: ScanItem[] = []
    const pending: ScanItem[] = []
    for (const e of entries) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue
      const full = join(dir, e.name)
      const key = normalizePath(full)
      if (shouldSkip(e.name, basename(dir)) || cachePaths.has(key) || noTouch.has(key)) {
        incomplete = true
        continue
      }

      const type = leftoverType(e.name, names)
      if (type) {
        const s = await measureFolder(full, deps.signal)
        size += s.sizeBytes
        files += s.fileCount
        progress.files += s.fileCount
        progress.bytes += s.sizeBytes
        if (s.sizeBytes >= min.leftover) {
          const text = LEFTOVER_TEXT[type]
          leftoversHere.push({
            id: full,
            kind: 'leftover',
            label: `${text.label} de ${basename(dir)}`,
            path: full,
            sizeBytes: s.sizeBytes,
            fileCount: s.fileCount,
            lastModified: s.newestMtime,
            safety: 'safe',
            whatIs: text.whatIs,
            ifDeleted: text.ifDeleted
          })
        }
        continue
      }

      const r = await visit(full, depth + 1, inRepo || isRepoRoot)
      size += r.size
      files += r.files
      activity = Math.max(activity, r.activity)
      stale.push(...r.stale)
      pending.push(...r.pending)
      if (r.incomplete) incomplete = true
    }

    // Quem decide se os restos podem ir embora é a raiz do projeto (a pasta
    // com .git): um frontend\node_modules parado não sai se o backend do
    // mesmo projeto mudou ontem. Fora de um repositório, decide a pasta dele.
    let pendingUp: ScanItem[] = []
    if (isRepoRoot) decide([...leftoversHere, ...pending], dir, activity)
    else if (inRepo) pendingUp = [...leftoversHere, ...pending]
    else decide(leftoversHere, dir, activity)

    // Esta pasta inteira está parada e é grande? Ela substitui as de dentro.
    // Dentro de um projeto (abaixo da pasta com .git) nada vira sugestão
    // sozinho: apagar o .git ou parte dos Assets estraga o projeto. O
    // projeto pode aparecer inteiro, e os restos dele (node_modules...) à parte.
    const isStaleHere =
      depth >= 1 &&
      !inRepo &&
      !incomplete &&
      size >= opts.minBytes &&
      activity > 0 &&
      activity < cutoff &&
      !isProtectedPath(dir, deps.sys)
    if (isStaleHere) {
      progress.found += 1 - stale.length
      const item = staleItem(dir, { sizeBytes: size, fileCount: files, newestMtime: activity }, now, true)
      return { size, files, activity, stale: [item], incomplete, pending: pendingUp }
    }
    return { size, files, activity, stale, incomplete, pending: pendingUp }
  }

  for (const root of opts.roots) {
    report(root, true)
    const r = await visit(root, 0, false)
    staleFound.push(...r.stale)
  }

  // 3) Downloads antigos
  progress.phase = 'downloads'
  const downloads: ScanItem[] = []
  if (deps.downloadsDir && onChosenDrives(deps.downloadsDir)) {
    report(deps.downloadsDir, true)
    const entries = await fsp.readdir(deps.downloadsDir, { withFileTypes: true }).catch(() => [])
    for (const e of entries) {
      if (!e.isFile() || !DOWNLOAD_EXTENSIONS.includes(extname(e.name).toLowerCase())) continue
      const full = join(deps.downloadsDir, e.name)
      const info = await fsp.lstat(full).catch(() => null)
      if (!info) continue
      const when = fileActivity(info)
      if (info.size < min.download || when >= cutoff) continue
      downloads.push({
        id: full,
        kind: 'download',
        label: e.name,
        path: full,
        sizeBytes: info.size,
        fileCount: 1,
        lastModified: when,
        safety: 'decide',
        whatIs: DOWNLOAD_TEXT.whatIs(describeAge(when, now)),
        ifDeleted: DOWNLOAD_TEXT.ifDeleted,
        guard: { root: full, newest: when, skipLeftovers: false }
      })
    }
  }

  checkCancel()
  const bySize = (a: ScanItem, b: ScanItem) => b.sizeBytes - a.sizeBytes
  return [...caches, ...leftovers.sort(bySize), ...downloads.sort(bySize), ...staleFound.sort(bySize)]
}
