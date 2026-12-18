// IPC = "comunicação entre processos". A tela não acessa o disco: ela manda
// um pedido com um nome ("scan:caches") e o processo principal responde.
// Tudo que vem da tela é conferido aqui: ela pode ter um defeito.
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fsp } from './fs'
import type { CleanResult, FullScanOptions, ScanItem } from '../shared/types'
import { afterClean, isInsidePath, MONTH_OPTIONS, normalizePath, type SystemFolders } from '../shared/rules'
import { knownCaches } from './cacheLocations'
import { assertSearchable, measureFolder, scanCaches, scanStale } from './scanner'
import { cleanItems } from './cleaner'
import { cleanableItems } from './cleanPlan'
import { unchangedSinceScan } from './changeGuard'
import { installedAppDirs } from './installedApps'
import { fullScan } from './fullScan'
import { isDriveRoot, listDrives } from './drives'

type UserFolder = 'home' | 'documents' | 'desktop' | 'downloads' | 'pictures' | 'videos' | 'music' | 'appData'
const USER_FOLDERS: UserFolder[] = ['home', 'documents', 'desktop', 'downloads', 'pictures', 'videos', 'music', 'appData']

function userFolder(name: UserFolder): string | null {
  try {
    return app.getPath(name)
  } catch {
    return null
  }
}

async function systemFolders(): Promise<SystemFolders> {
  const env = process.env
  const userProfile = env.USERPROFILE ?? app.getPath('home')
  // app.getPath segue as pastas movidas (Documentos no D:, Imagens no OneDrive...).
  const userFolders = [...USER_FOLDERS.map(userFolder), env.LOCALAPPDATA].filter(Boolean) as string[]
  const oneDrive = [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial].filter(Boolean) as string[]
  // Um "programa instalado" no próprio perfil ou numa pasta pessoal travaria
  // tudo; esses registros são ignorados.
  const apps = (await installedAppDirs()).filter(
    (dir) => ![userProfile, ...userFolders].some((keep) => isInsidePath(keep, dir))
  )
  return {
    windows: env.WINDIR ?? 'C:\\Windows',
    programFiles: [env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramData].filter(Boolean) as string[],
    userProfile,
    userFolders,
    noTouch: [...oneDrive, ...apps]
  }
}

function cachePathSet(): Set<string> {
  return new Set(knownCaches().map((c) => normalizePath(c.path)))
}

// Só pode ser limpo o que apareceu numa busca. Se a tela pedir para limpar
// um caminho qualquer, o pedido é ignorado. Cada aba guarda só o resultado da
// última busca dela: uma busca nova substitui a anterior.
type Source = 'cache' | 'stale' | 'full'
const found: Record<Source, Map<string, ScanItem>> = { cache: new Map(), stale: new Map(), full: new Map() }

function remember(source: Source, items: ScanItem[]): ScanItem[] {
  found[source] = new Map(items.map((item) => [item.id, item]))
  return items
}

/** Tudo que pode ser limpo agora, de todas as abas. */
function allowed(): Map<string, ScanItem> {
  return new Map([...found.cache, ...found.stale, ...found.full])
}

// Pastas que o usuário escolheu na janela do Windows. "Pastas paradas" só
// aceita uma delas, não um caminho qualquer vindo da tela.
const pickedFolders = new Set<string>()

// A busca em andamento (varredura completa ou pastas paradas), para poder cancelar.
let running: AbortController | null = null

function startRun(): AbortController {
  running?.abort()
  running = new AbortController()
  return running
}

function endRun(controller: AbortController) {
  if (running === controller) running = null
}

async function sizeOf(path: string): Promise<number> {
  const info = await fsp.lstat(path)
  return info.isDirectory() ? (await measureFolder(path)).sizeBytes : info.size
}

export function registerIpc(): void {
  // Começa a ler a lista de programas instalados já na abertura do app.
  void installedAppDirs()

  ipcMain.handle('scan:caches', async () => remember('cache', await scanCaches(knownCaches())))

  ipcMain.handle('dialog:pickFolder', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options = { properties: ['openDirectory' as const] }
    const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (res.canceled || !res.filePaths[0]) return null
    pickedFolders.add(normalizePath(res.filePaths[0]))
    return res.filePaths[0]
  })

  ipcMain.handle('scan:stale', async (_event, folder: string, months: number) => {
    if (typeof folder !== 'string' || !pickedFolders.has(normalizePath(folder))) throw new Error('pasta não escolhida')
    if (!MONTH_OPTIONS.includes(months)) throw new Error('prazo inválido')
    const controller = startRun()
    try {
      const sys = await systemFolders()
      await assertSearchable(folder, sys)
      return remember('stale', await scanStale(folder, months, sys, { signal: controller.signal, cachePaths: cachePathSet() }))
    } finally {
      endRun(controller)
    }
  })

  ipcMain.handle('drives:list', () => listDrives())

  ipcMain.handle('fullscan:start', async (event, opts: FullScanOptions) => {
    if (!MONTH_OPTIONS.includes(opts?.months)) throw new Error('prazo inválido')
    if (!Number.isFinite(opts.minBytes) || opts.minBytes < 0) throw new Error('tamanho inválido')
    const controller = startRun()
    const roots = [...new Set((Array.isArray(opts.roots) ? opts.roots : []).filter(isDriveRoot).map((r) => r.toUpperCase()))]
    try {
      const items = await fullScan(
        { roots, months: opts.months, minBytes: opts.minBytes },
        {
          sys: await systemFolders(),
          caches: knownCaches(),
          downloadsDir: app.getPath('downloads'),
          signal: controller.signal,
          // O processo principal "empurra" o andamento para a tela.
          onProgress: (p) => {
            if (!event.sender.isDestroyed()) event.sender.send('fullscan:progress', p)
          }
        }
      )
      return remember('full', items)
    } finally {
      endRun(controller)
    }
  })

  ipcMain.handle('scan:cancel', () => running?.abort())

  ipcMain.handle('clean', async (_event, ids: string[]): Promise<CleanResult[]> => {
    if (!Array.isArray(ids)) return []
    const items = cleanableItems(ids, allowed(), await systemFolders(), cachePathSet())
    const results = await cleanItems(items, {
      trash: (p) => shell.trashItem(p),
      listChildren: async (dir) => (await readdir(dir)).map((name) => join(dir, name)),
      sizeOf,
      unchanged: unchangedSinceScan
    })
    // O que foi limpo sai da lista; o que sobrou fica com o tamanho certo,
    // e as pastas que continham algo limpo perdem o espaço liberado.
    for (const source of ['cache', 'stale', 'full'] as const) {
      remember(source, afterClean([...found[source].values()], items, results))
    }
    // Pedido que não foi limpo nem estava dentro de algo limpo (desconhecido ou
    // protegido): volta como recusado, para a tela explicar em vez de sumir.
    const known = allowed()
    for (const id of new Set(ids)) {
      if (results.some((r) => r.id === id)) continue
      const asked = known.get(id)
      const covered = asked && items.some((i) => isInsidePath(asked.path, i.path))
      if (!covered) results.push({ id, ok: false, trashed: 0, failed: 0, freedBytes: 0, refused: true })
    }
    return results
  })

  ipcMain.handle('showInFolder', (_event, path: string) => {
    if (allowed().has(path)) shell.showItemInFolder(path)
  })
}
