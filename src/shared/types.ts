// Tipos usados pelos dois lados (processo principal e tela).
// Como a tela não acessa o disco, tudo que ela sabe chega nestes formatos.

/** "cache" = pasta de cache conhecida; "stale" = pasta parada há muito tempo. */
export type ItemKind = 'cache' | 'stale'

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

/**
 * Tudo que a tela pode pedir ao processo principal.
 * No app de verdade quem implementa é o preload (src/preload/index.ts);
 * no modo demonstração é o demoApi (src/renderer/src/demoApi.ts).
 */
export interface FaxinaApi {
  scanCaches(): Promise<ScanItem[]>
  pickFolder(): Promise<string | null>
  scanStale(folder: string, months: number): Promise<ScanItem[]>
  clean(ids: string[]): Promise<CleanResult[]>
  showInFolder(path: string): Promise<void>
}
