// IPC = "comunicação entre processos". A tela não acessa o disco: ela manda
// um pedido por um canal (ver shared/channels.ts) e o processo principal
// responde. Este arquivo só liga cada canal à sessão (session.ts), onde ficam
// as travas; tudo que chega da tela é conferido lá.
import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fsp } from './fs'
import type { SweepwiseApi } from '../shared/types'
import { CHANNELS, PROGRESS_CHANNEL, type InvokeName } from '../shared/channels'
import { knownCaches } from './cacheLocations'
import { diskBytes, measureFolder } from './scanner'
import { installedAppDirs } from './installedApps'
import { buildSystemFolders, type UserFolderName } from './systemFolders'
import { createSession } from './session'
import { listDrives } from './drives'

function userFolder(name: UserFolderName): string | null {
  try {
    return app.getPath(name)
  } catch {
    return null
  }
}

async function sizeOf(path: string): Promise<number> {
  const info = await fsp.lstat(path)
  return info.isDirectory() ? (await measureFolder(path)).sizeBytes : diskBytes(info)
}

/**
 * Liga um canal a uma função. O compilador confere que a resposta tem o tipo
 * que a SweepwiseApi promete à tela; os argumentos chegam como unknown.
 */
function handle<K extends InvokeName>(
  name: K,
  fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => ReturnType<SweepwiseApi[K]>
): void {
  ipcMain.handle(CHANNELS[name], fn)
}

export function registerIpc(): void {
  // Começa a ler a lista de programas instalados já na abertura do app.
  installedAppDirs().catch(() => {})

  const session = createSession({
    systemFolders: async () =>
      buildSystemFolders({
        env: process.env,
        getPath: userFolder,
        appDirs: await installedAppDirs(),
        realpath: (p) => fsp.realpath(p)
      }),
    knownCaches,
    downloadsDir: () => userFolder('downloads'),
    realpath: (p) => fsp.realpath(p),
    trash: (p) => shell.trashItem(p),
    listChildren: async (dir) => (await readdir(dir)).map((name) => join(dir, name)),
    sizeOf
  })

  handle('scanCaches', () => session.scanCaches())

  handle('pickFolder', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options = { properties: ['openDirectory' as const] }
    const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (res.canceled || !res.filePaths[0]) return null
    return session.registerPicked(res.filePaths[0])
  })

  handle('scanStale', (_event, folder, months) => session.scanStale(folder, months))

  handle('listDrives', () => listDrives())

  handle('fullScan', (event, options) =>
    // O processo principal "empurra" o andamento para a tela.
    session.fullScan(options, (p) => {
      if (!event.sender.isDestroyed()) event.sender.send(PROGRESS_CHANNEL, p)
    })
  )

  handle('cancelScan', async () => session.cancel())

  handle('clean', (_event, ids) => session.clean(ids))

  handle('showInFolder', async (_event, path) => {
    if (session.canShow(path)) shell.showItemInFolder(path)
  })
}
