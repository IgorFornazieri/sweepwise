// Nomes dos canais do IPC, num lugar só: o preload e o processo principal
// usam esta tabela, e o compilador confere que existe um canal para cada
// função da SweepwiseApi. Formato: "assunto:ação".
import type { SweepwiseApi } from './types'

/** As funções da API que são pergunta e resposta (invoke/handle). */
export type InvokeName = Exclude<keyof SweepwiseApi, 'onFullScanProgress'>

export const CHANNELS = {
  scanCaches: 'cache:scan',
  pickFolder: 'folder:pick',
  scanStale: 'stale:scan',
  listDrives: 'drives:list',
  fullScan: 'full:scan',
  cancelScan: 'scan:cancel',
  clean: 'items:clean',
  showInFolder: 'items:show'
} as const satisfies Record<InvokeName, string>

/** O processo principal manda o andamento da varredura completa por este canal. */
export const PROGRESS_CHANNEL = 'full:progress'
