// Tipos usados pelos dois lados (processo principal e tela).
// Como a tela não acessa o disco, tudo que ela sabe chega nestes formatos.

/**
 * O tipo do item decide como ele é limpo:
 * - "cache": esvazia por dentro e mantém a pasta;
 * - os outros vão inteiros para a Lixeira.
 */
export type ItemKind = 'cache' | 'stale' | 'leftover' | 'download'

/** As três abas da tela. Cada uma guarda o resultado da última busca dela. */
export type TabId = 'cache' | 'stale' | 'full'

/**
 * "safe": nada seu se perde e o programa refaz sozinho (no máximo, a próxima abertura demora um pouco);
 * "caution": nada seu se perde, mas volta só com um passo seu ou uma espera longa (npm install, reimportar);
 * "decide": só você sabe se ainda precisa.
 */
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
 * novo, do mesmo jeito que a busca mediu. A limpeza é recusada se algo mudou
 * (arquivo ou pasta mais nova que `newest`), se não deu para ler tudo, ou se
 * o caminho agora leva a outro lugar (`real` diferente).
 */
export interface ChangeGuard {
  /** A pasta conferida: a própria pasta, ou a raiz do projeto no caso de node_modules. */
  root: string
  /** Data do arquivo ou pasta mais nova de `root` na hora da varredura. */
  newest: number
  /** As datas de node_modules, Library do Unity e .godot não contam (como na busca). */
  skipLeftovers: boolean
  /** Caminho real do item (sem atalhos nem junções), guardado quando a busca termina. Sem ele, a limpeza é recusada. */
  real?: string
}

export interface CleanResult {
  id: string
  ok: boolean
  /** Quantos itens foram para a Lixeira. */
  trashed: number
  /** Quantos falharam (arquivo em uso, sem permissão...). */
  failed: number
  freedBytes: number
  /**
   * Nada foi feito: o item mudou depois da busca, não apareceu numa busca
   * ou é protegido.
   */
  refused?: boolean
  /** O item vai inteiro para a Lixeira (pasta parada, resto, download): `failed: 1` quer dizer que ele todo ficou. */
  wholeItem?: boolean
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
 * No app de verdade quem implementa é o preload (src/preload/index.ts), e o
 * processo principal responde em src/main/ipc.ts; no modo demonstração é o
 * demoApi (src/renderer/src/demoApi.ts). Os erros chegam com um código
 * (ver src/shared/errors.ts).
 */
export interface SweepwiseApi {
  scanCaches(): Promise<ScanItem[]>
  /** Abre a janela do Windows para escolher uma pasta. Devolve o caminho real (sem junções). */
  pickFolder(): Promise<string | null>
  /**
   * Só aceita a pasta escolhida no pickFolder. Pode rejeitar com: not-picked,
   * invalid-months, skipped-area, inside-project, apps-unavailable, busy, cancelled.
   */
  scanStale(folder: string, months: number): Promise<ScanItem[]>
  listDrives(): Promise<DriveInfo[]>
  /** Varre os discos inteiros. Pode rejeitar com: invalid-options, apps-unavailable, busy, cancelled. */
  fullScan(options: FullScanOptions): Promise<ScanItem[]>
  /** Cancela a busca em andamento (varredura completa ou pastas paradas). */
  cancelScan(): Promise<void>
  /** Avisa o andamento da varredura completa. Devolve a função para parar de ouvir. */
  onFullScanProgress(callback: (progress: FullScanProgress) => void): () => void
  /**
   * Manda para a Lixeira. Todo id pedido volta com um resultado; os que não
   * puderam ser limpos vêm com `refused`. Pode rejeitar com: apps-unavailable, busy.
   */
  clean(ids: string[]): Promise<CleanResult[]>
  showInFolder(path: string): Promise<void>
}
