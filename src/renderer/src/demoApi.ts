// Versão de mentira da API, para o app rodar no navegador (GitHub Pages)
// sem tocar em disco nenhum. Implementa a mesma interface SweepwiseApi.
import type { CleanResult, SweepwiseApi, FullScanProgress, ScanItem } from '../../shared/types'
import { describeAge, isInsidePath, isStale } from '../../shared/rules'
import { CACHE_CATALOG, DOWNLOAD_TEXT, LEFTOVER_TEXT, STALE_TEXT, type LeftoverType } from '../../shared/catalog'
import { appError } from '../../shared/errors'

const DAY = 86_400_000
const MB = 1024 * 1024
const GB = 1024 * MB
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function createDemoApi(now = Date.now(), delayMs = 700): SweepwiseApi {
  const home = 'C:\\Users\\voce'
  const local = `${home}\\AppData\\Local`
  const roaming = `${home}\\AppData\\Roaming`

  function cache(catalogId: string, path: string, mb: number, files: number, daysAgo: number): ScanItem {
    const entry = CACHE_CATALOG.find((c) => c.id === catalogId)!
    return {
      id: path,
      kind: 'cache',
      label: entry.label,
      path,
      sizeBytes: mb * MB,
      fileCount: files,
      lastModified: now - daysAgo * DAY,
      safety: entry.safety,
      whatIs: entry.whatIs,
      ifDeleted: entry.ifDeleted
    }
  }

  function stale(path: string, bytes: number, files: number, daysAgo: number): ScanItem {
    const lastModified = now - daysAgo * DAY
    return {
      id: path,
      kind: 'stale',
      label: path.split('\\').pop()!,
      path,
      sizeBytes: bytes,
      fileCount: files,
      lastModified,
      safety: 'decide',
      whatIs: STALE_TEXT.whatIs(describeAge(lastModified, now)),
      ifDeleted: STALE_TEXT.ifDeleted
    }
  }

  function leftover(type: LeftoverType, project: string, bytes: number, files: number): ScanItem {
    const text = LEFTOVER_TEXT[type]
    const path = `${project}\\${text.dirName}`
    return {
      id: path,
      kind: 'leftover',
      label: `${text.label} de ${project.split('\\').pop()}`,
      path,
      sizeBytes: bytes,
      fileCount: files,
      lastModified: now - 300 * DAY,
      safety: 'caution',
      whatIs: text.whatIs,
      ifDeleted: text.ifDeleted
    }
  }

  function download(name: string, mb: number, daysAgo: number): ScanItem {
    const lastModified = now - daysAgo * DAY
    const path = `${home}\\Downloads\\${name}`
    return {
      id: path,
      kind: 'download',
      label: name,
      path,
      sizeBytes: mb * MB,
      fileCount: 1,
      lastModified,
      safety: 'decide',
      whatIs: DOWNLOAD_TEXT.whatIs(describeAge(lastModified, now)),
      ifDeleted: DOWNLOAD_TEXT.ifDeleted
    }
  }

  let caches: ScanItem[] = [
    cache('temp', `${local}\\Temp`, 2_310, 4_812, 0),
    cache('npm', `${local}\\npm-cache`, 1_640, 21_377, 3),
    cache('nvidia-dx', `${local}\\NVIDIA\\DXCache`, 1_120, 860, 2),
    cache('capcut', `${local}\\CapCut\\User Data\\Cache`, 3_480, 9_220, 12),
    cache('chrome', `${local}\\Google\\Chrome\\User Data\\Default\\Cache`, 812, 3_120, 0),
    cache('discord', `${roaming}\\discord\\Cache`, 460, 5_310, 1),
    cache('steam-html', `${local}\\Steam\\htmlcache`, 380, 2_040, 5),
    cache('vscode', `${roaming}\\Code\\Cache`, 96, 310, 1)
  ]

  const folder = `${home}\\Projetos`
  let staleList: ScanItem[] = [
    stale(`${folder}\\tcc-faculdade-2018`, 3_900 * MB, 12_044, 2_100),
    stale(`${folder}\\jogo-unity-teste`, 7_450 * MB, 30_811, 420),
    stale(`${folder}\\app-ionic-antigo`, 1_210 * MB, 48_990, 900),
    stale(`${folder}\\site-portfolio-v1`, 380 * MB, 22_001, 260),
    stale(`${folder}\\estudos-angular-8`, 640 * MB, 61_230, 1_500),
    stale(`${folder}\\backup-fotos-celular`, 5_600 * MB, 2_311, 120),
    stale(`${folder}\\react-todo-2025`, 290 * MB, 18_420, 60)
  ]

  let full: ScanItem[] = [
    ...caches,
    leftover('node_modules', 'D:\\Projetos\\app-ionic-antigo', 690 * MB, 48_200),
    leftover('unity', 'D:\\Unity\\jogo-plataforma-2023', 4.2 * GB, 61_400),
    leftover('godot', 'D:\\Godot\\prototipo-cartas', 310 * MB, 2_900),
    download('setup-obs-studio-29.exe', 140, 400),
    download('fotos-viagem-2021.zip', 2_300, 1_100),
    download('ubuntu-22.04-desktop.iso', 4_700, 700),
    stale('D:\\Jogos\\mods-skyrim-2022', 18.4 * GB, 41_200, 900),
    stale('D:\\Videos\\gravacoes-antigas', 11.2 * GB, 87, 500),
    stale('C:\\Users\\voce\\Documents\\Faculdade', 2.1 * GB, 5_340, 1_800)
  ]

  const progressListeners = new Set<(p: FullScanProgress) => void>()
  let cancelled = false

  function removeCleaned(list: ScanItem[], gone: ScanItem[]): ScanItem[] {
    return list.filter((i) => !gone.some((g) => i.id === g.id || (g.kind !== 'cache' && isInsidePath(i.path, g.path))))
  }

  return {
    async scanCaches() {
      await wait(delayMs)
      return [...caches]
    },
    async pickFolder() {
      return folder
    },
    async scanStale(_folder, months) {
      cancelled = false
      for (let i = 0; i < 4; i++) {
        await wait(delayMs / 4)
        if (cancelled) throw appError('cancelled')
      }
      return staleList.filter((i) => isStale(i.lastModified, now, months)).sort((a, b) => b.sizeBytes - a.sizeBytes)
    },
    async listDrives() {
      return [
        { root: 'C:\\', freeBytes: 118 * GB, totalBytes: 476 * GB },
        { root: 'D:\\', freeBytes: 912 * GB, totalBytes: 1863 * GB }
      ]
    },
    async fullScan(options) {
      cancelled = false
      const fakePaths = ['C:\\Users\\voce\\Documents', 'C:\\Users\\voce\\Videos', 'D:\\Projetos', 'D:\\Unity', 'D:\\Godot', 'D:\\Jogos', 'D:\\Videos']
      const steps = 14
      for (let i = 0; i <= steps; i++) {
        if (cancelled) throw appError('cancelled')
        const p: FullScanProgress = {
          phase: i === 0 ? 'caches' : i === steps ? 'downloads' : 'disk',
          currentPath: i === 0 ? 'Caches conhecidos' : fakePaths[i % fakePaths.length],
          files: i * 48_311,
          bytes: i * 9.7 * GB,
          found: Math.round((i / steps) * full.length),
          elapsedMs: i * 900
        }
        progressListeners.forEach((cb) => cb(p))
        await wait(delayMs / 3)
      }
      // Como no app: caches sempre; o resto só se estiver parado há mais que o prazo.
      return full.filter(
        (i) =>
          options.roots.some((r) => i.path.startsWith(r)) &&
          (i.kind !== 'stale' || i.sizeBytes >= options.minBytes) &&
          (i.kind === 'cache' || isStale(i.lastModified, now, options.months))
      )
    },
    async cancelScan() {
      cancelled = true
    },
    onFullScanProgress(callback) {
      progressListeners.add(callback)
      return () => progressListeners.delete(callback)
    },
    async clean(ids) {
      await wait(delayMs)
      const all = [...caches, ...staleList, ...full]
      const gone = all.filter((i, idx) => ids.includes(i.id) && all.findIndex((x) => x.id === i.id) === idx)
      const results: CleanResult[] = gone.map((i) => ({
        id: i.id,
        ok: true,
        trashed: i.kind === 'cache' ? i.fileCount : 1,
        failed: 0,
        freedBytes: i.sizeBytes,
        wholeItem: i.kind !== 'cache'
      }))
      caches = removeCleaned(caches, gone)
      staleList = removeCleaned(staleList, gone)
      full = removeCleaned(full, gone)
      return results
    },
    async showInFolder() {}
  }
}
