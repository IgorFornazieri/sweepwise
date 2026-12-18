// Preload: roda antes da tela carregar e é a ÚNICA ponte entre a tela e o Node.
// Ele expõe em window.sweepwise só estas funções, nada mais.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { SweepwiseApi, FullScanProgress } from '../shared/types'

const api: SweepwiseApi = {
  scanCaches: () => ipcRenderer.invoke('scan:caches'),
  pickFolder: () => ipcRenderer.invoke('dialog:pickFolder'),
  scanStale: (folder, months) => ipcRenderer.invoke('scan:stale', folder, months),
  listDrives: () => ipcRenderer.invoke('drives:list'),
  fullScan: (options) => ipcRenderer.invoke('fullscan:start', options),
  cancelFullScan: () => ipcRenderer.invoke('fullscan:cancel'),
  // "invoke" é pergunta e resposta; o andamento é o contrário: o processo
  // principal manda mensagens sozinho, e a tela fica ouvindo.
  onFullScanProgress: (callback) => {
    const listener = (_event: IpcRendererEvent, progress: FullScanProgress) => callback(progress)
    ipcRenderer.on('fullscan:progress', listener)
    return () => ipcRenderer.removeListener('fullscan:progress', listener)
  },
  clean: (ids) => ipcRenderer.invoke('clean', ids),
  showInFolder: (path) => ipcRenderer.invoke('showInFolder', path)
}

contextBridge.exposeInMainWorld('sweepwise', api)
