// Varredura completa: percorre discos inteiros (C:, D:...) procurando
// 1) caches conhecidos do catálogo;
// 2) restos de projetos parados (node_modules, Library do Unity, .godot);
// 3) instaladores antigos na pasta Downloads;
// 4) pastas grandes em que nada mudou há meses.
import { fsp } from './fs'
import { basename, extname, join } from 'node:path'
import type { FullScanOptions, FullScanProgress, ScanItem } from '../shared/types'
import { describeAge, isProtectedPath, normalizePath, staleCutoff, type SystemFolders } from '../shared/rules'
import { DOWNLOAD_EXTENSIONS, DOWNLOAD_TEXT, LEFTOVER_TEXT, type LeftoverType } from '../shared/catalog'
import { measureFolder, scanCaches, staleItem, type FoundCache } from './scanner'

/** Pastas em que a varredura nem entra: sistema, programas instalados, jogos gerenciados por lojas. */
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
  'steamapps' // jogos da Steam: desinstale pela Steam, não apagando a pasta
])

function shouldSkip(name: string): boolean {
  const n = name.toLowerCase()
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

function leftoverType(dirName: string, siblings: Set<string>): LeftoverType | null {
  const n = dirName.toLowerCase()
  if (n === 'node_modules') return 'node_modules'
  if (n === 'library' && siblings.has('assets') && siblings.has('projectsettings')) return 'unity'
  if (n === '.godot' && siblings.has('project.godot')) return 'godot'
  return null
}

export class CancelledError extends Error {
  constructor() {
    super('cancelled')
  }
}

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

  // 1) Caches do catálogo
  report('Caches conhecidos', true)
  const caches = (await scanCaches(deps.caches, deps.signal)).filter((c) => c.sizeBytes >= min.cache)
  checkCancel()
  progress.found += caches.length
  const cachePaths = new Set(deps.caches.map((c) => normalizePath(c.path)))

  // 2 e 4) Discos
  const leftovers: ScanItem[] = []
  const staleFound: ScanItem[] = []
  progress.phase = 'disk'

  async function visit(dir: string, depth: number): Promise<DirResult> {
    checkCancel()
    let entries
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return { size: 0, files: 0, activity: 0, stale: [] }
    }
    const names = new Set(entries.map((e) => e.name.toLowerCase()))
    let size = 0
    let files = 0
    let activity = 0

    // Arquivos desta pasta: lê em lotes de 64 ao mesmo tempo.
    const fileEntries = entries.filter((e) => e.isFile())
    for (let i = 0; i < fileEntries.length; i += 64) {
      const batch = fileEntries.slice(i, i + 64)
      const infos = await Promise.all(batch.map((e) => fsp.lstat(join(dir, e.name)).catch(() => null)))
      for (const info of infos) {
        if (!info) continue
        size += info.size
        files++
        activity = Math.max(activity, info.mtimeMs)
      }
    }
    progress.files += files
    progress.bytes += size
    report(dir)

    const stale: ScanItem[] = []
    const leftoversHere: ScanItem[] = []
    for (const e of entries) {
      if (!e.isDirectory() || e.isSymbolicLink() || shouldSkip(e.name)) continue
      const full = join(dir, e.name)
      if (cachePaths.has(normalizePath(full))) continue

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

      const r = await visit(full, depth + 1)
      size += r.size
      files += r.files
      activity = Math.max(activity, r.activity)
      stale.push(...r.stale)
    }

    // Projeto parado: os restos dele podem ir embora sem medo.
    if (leftoversHere.length > 0 && activity < cutoff) {
      leftovers.push(...leftoversHere)
      progress.found += leftoversHere.length
    }

    // Esta pasta inteira está parada e é grande? Ela substitui as de dentro.
    const isStaleHere =
      depth >= 1 &&
      size >= opts.minBytes &&
      activity > 0 &&
      activity < cutoff &&
      !isProtectedPath(dir, deps.sys)
    if (isStaleHere) {
      progress.found += 1 - stale.length
      return { size, files, activity, stale: [staleItem(dir, { sizeBytes: size, fileCount: files, newestMtime: activity }, now)] }
    }
    return { size, files, activity, stale }
  }

  for (const root of opts.roots) {
    report(root, true)
    const r = await visit(root, 0)
    staleFound.push(...r.stale)
  }

  // 3) Downloads antigos
  progress.phase = 'downloads'
  const downloads: ScanItem[] = []
  if (deps.downloadsDir) {
    report(deps.downloadsDir, true)
    const entries = await fsp.readdir(deps.downloadsDir, { withFileTypes: true }).catch(() => [])
    for (const e of entries) {
      if (!e.isFile() || !DOWNLOAD_EXTENSIONS.includes(extname(e.name).toLowerCase())) continue
      const full = join(deps.downloadsDir, e.name)
      const info = await fsp.lstat(full).catch(() => null)
      if (!info || info.size < min.download || info.mtimeMs >= cutoff) continue
      downloads.push({
        id: full,
        kind: 'download',
        label: e.name,
        path: full,
        sizeBytes: info.size,
        fileCount: 1,
        lastModified: info.mtimeMs,
        safety: 'decide',
        whatIs: DOWNLOAD_TEXT.whatIs(describeAge(info.mtimeMs, now)),
        ifDeleted: DOWNLOAD_TEXT.ifDeleted
      })
    }
  }

  checkCancel()
  const bySize = (a: ScanItem, b: ScanItem) => b.sizeBytes - a.sizeBytes
  return [...caches, ...leftovers.sort(bySize), ...downloads.sort(bySize), ...staleFound.sort(bySize)]
}
