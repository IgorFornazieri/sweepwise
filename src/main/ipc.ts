// IPC = "comunicação entre processos". A tela não acessa o disco: ela manda
// um pedido com um nome ("scan:caches") e o processo principal responde.
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { FullScanOptions, ScanItem } from '../shared/types'
import { isProtectedPath, withoutNested, type SystemFolders } from '../shared/rules'
import { knownCaches } from './cacheLocations'
import { scanCaches, scanStale } from './scanner'
import { cleanItems } from './cleaner'
import { fullScan } from './fullScan'
import { isDriveRoot, listDrives } from './drives'

function systemFolders(): SystemFolders {
  const env = process.env
  return {
    windows: env.WINDIR ?? 'C:\\Windows',
    programFiles: [env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramData].filter(Boolean) as string[],
    userProfile: env.USERPROFILE ?? ''
  }
}

// Só pode ser limpo o que apareceu numa varredura. Se a tela pedir para
// limpar um caminho qualquer, o pedido é ignorado.
const allowed = new Map<string, ScanItem>()

function remember(items: ScanItem[]): ScanItem[] {
  for (const item of items) allowed.set(item.id, item)
  return items
}

// Controle da varredura completa em andamento (para poder cancelar).
let running: AbortController | null = null

export function registerIpc(): void {
  ipcMain.handle('scan:caches', async () => remember(await scanCaches(knownCaches())))

  ipcMain.handle('scan:stale', async (_event, folder: string, months: number) =>
    remember(await scanStale(folder, months, systemFolders()))
  )

  ipcMain.handle('dialog:pickFolder', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options = { properties: ['openDirectory' as const] }
    const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return res.canceled ? null : res.filePaths[0]
  })

  ipcMain.handle('drives:list', () => listDrives())

  ipcMain.handle('fullscan:start', async (event, opts: FullScanOptions) => {
    running?.abort()
    const controller = new AbortController()
    running = controller
    const roots = opts.roots.filter(isDriveRoot)
    try {
      const items = await fullScan(
        { roots, months: opts.months, minBytes: opts.minBytes },
        {
          sys: systemFolders(),
          caches: knownCaches(),
          downloadsDir: app.getPath('downloads'),
          signal: controller.signal,
          // O processo principal "empurra" o andamento para a tela.
          onProgress: (p) => {
            if (!event.sender.isDestroyed()) event.sender.send('fullscan:progress', p)
          }
        }
      )
      return remember(items)
    } finally {
      if (running === controller) running = null
    }
  })

  ipcMain.handle('fullscan:cancel', () => running?.abort())

  ipcMain.handle('clean', async (_event, ids: string[]) => {
    const sys = systemFolders()
    const items = ids
      .map((id) => allowed.get(id))
      .filter((i): i is ScanItem => i !== undefined && !isProtectedPath(i.path, sys))
    // Se uma pasta e algo dentro dela foram marcados, basta mandar a pasta.
    const results = await cleanItems(withoutNested(items), {
      trash: (p) => shell.trashItem(p),
      listChildren: async (dir) => (await readdir(dir)).map((name) => join(dir, name))
    })
    for (const r of results) if (r.ok) allowed.delete(r.id)
    return results
  })

  ipcMain.handle('showInFolder', (_event, path: string) => {
    if (allowed.has(path)) shell.showItemInFolder(path)
  })
}
