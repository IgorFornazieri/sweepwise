// Tipos usados pelos dois lados (processo principal e tela).
// Como a tela não acessa o disco, tudo que ela sabe chega nestes formatos.

/**
 * O tipo do item decide como ele é limpo:
 * - "cache": esvazia por dentro e mantém a pasta;
 * - os outros vão inteiros para a Lixeira.
 */
export type ItemKind = 'cache' | 'stale' | 'leftover' | 'download'

/** "safe" = pode limpar sem medo; "caution" = funciona, mas tem um efeito; "decide" = só você sabe. */
export type Safety = 'safe' | 'caution' | 'decide'

export interface ScanItem {
  /** Identificador único. Usamos o caminho completo. */
  id: string
  kind: ItemKind
  /** Nome amigável ("Cache do npm") ou o nome da pasta. */
  label: string
  path: string
  sizeBytes: number
  fileCount: number
  /** Data (em ms) do arquivo mais recente lá dentro. */
  lastModified: number
  safety: Safety
  /** O que é isso, em uma frase. */
  whatIs: string
  /** O que acontece se apagar. */
  ifDeleted: string
}

export interface CleanResult {
  id: string
  ok: boolean
  /** Quantos itens foram para a Lixeira. */
  trashed: number
  /** Quantos falharam (arquivo em uso, sem permissão...). */
  failed: number
  freedBytes: number
}

export interface DriveInfo {
  /** "C:\" */
  root: string
  freeBytes: number
  totalBytes: number
}

export interface FullScanOptions {
  /** Discos a varrer, ex.: ["C:\\", "D:\\"]. */
  roots: string[]
  months: number
  /** Tamanho mínimo de uma pasta parada para aparecer. */
  minBytes: number
}

export interface FullScanProgress {
  phase: 'caches' | 'disk' | 'downloads'
  currentPath: string
  files: number
  bytes: number
  found: number
  elapsedMs: number
}

/**
 * Tudo que a tela pode pedir ao processo principal.
 * No app de verdade quem implementa é o preload (src/preload/index.ts);
 * no modo demonstração é o demoApi (src/renderer/src/demoApi.ts).
 */
export interface SweepwiseApi {
  scanCaches(): Promise<ScanItem[]>
  pickFolder(): Promise<string | null>
  scanStale(folder: string, months: number): Promise<ScanItem[]>
  listDrives(): Promise<DriveInfo[]>
  /** Varre os discos inteiros. Rejeita com "cancelled" se for cancelada. */
  fullScan(options: FullScanOptions): Promise<ScanItem[]>
  cancelFullScan(): Promise<void>
  /** Avisa o andamento da varredura completa. Devolve a função para parar de ouvir. */
  onFullScanProgress(callback: (progress: FullScanProgress) => void): () => void
  clean(ids: string[]): Promise<CleanResult[]>
  showInFolder(path: string): Promise<void>
}
