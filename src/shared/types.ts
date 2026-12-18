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
  /** Como conferir, antes de limpar, se nada mudou desde a varredura (só o processo principal usa). */
  guard?: ChangeGuard
}

/**
 * Antes de mandar um item para a Lixeira, o processo principal mede `root` de
 * novo: se aparecer um arquivo mais novo que `newest`, a limpeza é recusada.
 */
export interface ChangeGuard {
  /** A pasta conferida: a própria pasta, ou a raiz do projeto no caso de node_modules. */
  root: string
  /** Data do arquivo mais novo de `root` na hora da varredura. */
  newest: number
  /** Medir sem entrar em node_modules, Library do Unity e .godot (como a varredura completa faz). */
  skipLeftovers: boolean
}

export interface CleanResult {
  id: string
  ok: boolean
  /** Quantos itens foram para a Lixeira. */
  trashed: number
  /** Quantos falharam (arquivo em uso, sem permissão...). */
  failed: number
  freedBytes: number
  /** A pasta mudou depois da varredura, então nada foi feito. */
  refused?: boolean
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
  /** Só aceita a pasta escolhida no pickFolder. Rejeita com "cancelled" se for cancelada. */
  scanStale(folder: string, months: number): Promise<ScanItem[]>
  listDrives(): Promise<DriveInfo[]>
  /** Varre os discos inteiros. Rejeita com "cancelled" se for cancelada. */
  fullScan(options: FullScanOptions): Promise<ScanItem[]>
  /** Cancela a busca em andamento (varredura completa ou pastas paradas). */
  cancelScan(): Promise<void>
  /** Avisa o andamento da varredura completa. Devolve a função para parar de ouvir. */
  onFullScanProgress(callback: (progress: FullScanProgress) => void): () => void
  clean(ids: string[]): Promise<CleanResult[]>
  showInFolder(path: string): Promise<void>
}
