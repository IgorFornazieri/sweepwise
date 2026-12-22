// Estado global da tela com Zustand.
// Qualquer componente lê daqui com useSweepwise((s) => s.algumaCoisa) e só
// redesenha quando aquela "algumaCoisa" muda.
import { create } from 'zustand'
import type { CleanResult, DriveInfo, SweepwiseApi, FullScanProgress, ScanItem, TabId } from '../../shared/types'
import { afterClean, formatBytes, withoutNested } from '../../shared/rules'
import { errorCode, type ErrorCode } from '../../shared/errors'
import { api } from './api'

export type { TabId }

export interface SweepwiseState {
  tab: TabId
  /** O resultado da última busca de cada aba. */
  lists: Record<TabId, ScanItem[]>
  /** Já procurou pelo menos uma vez? (para mostrar "nada encontrado" só depois) */
  scanned: Record<TabId, boolean>
  folder: string | null
  months: number
  /** ids marcados com o checkbox */
  selected: string[]
  /** O que está rodando agora: a busca de uma aba ou a limpeza. */
  busy: TabId | 'clean' | null
  message: string | null
  // varredura completa
  drives: DriveInfo[]
  roots: string[]
  minBytes: number
  progress: FullScanProgress | null

  setTab: (tab: TabId) => void
  setMonths: (months: number) => void
  setMinBytes: (bytes: number) => void
  toggle: (id: string) => void
  setChecked: (ids: string[], checked: boolean) => void
  /** Troca a seleção inteira por estes ids (ex.: "Marcar só os seguros"). */
  selectOnly: (ids: string[]) => void
  pickFolder: () => Promise<void>
  scanCaches: () => Promise<void>
  scanStale: () => Promise<void>
  loadDrives: () => Promise<void>
  toggleRoot: (root: string) => void
  startFullScan: () => Promise<void>
  /** Cancela a busca em andamento (varredura completa ou pastas paradas). */
  cancelScan: () => Promise<void>
  clean: () => Promise<void>
  /** Abre a pasta do item no Explorer (no app de verdade). */
  showInFolder: (path: string) => Promise<void>
  dismissMessage: () => void
}

/** Todos os itens das três abas, sem repetir (o mesmo cache pode estar em duas). */
export function allItems(s: Pick<SweepwiseState, 'lists'>): ScanItem[] {
  const seen = new Map<string, ScanItem>()
  for (const list of Object.values(s.lists)) for (const item of list) seen.set(item.id, item)
  return [...seen.values()]
}

/** As frases para os códigos de erro do processo principal (ver shared/errors.ts). */
const ERROR_TEXT: Record<ErrorCode, string> = {
  cancelled: 'Busca cancelada.',
  'inside-project':
    'Essa pasta faz parte de um projeto (tem .git ou é um monorepo). Escolha a pasta de cima: o projeto é avaliado inteiro, nunca em pedaços.',
  'skipped-area': 'O Sweepwise não procura dentro dessa pasta: é do sistema, de programas, de jogos ou de dados de apps.',
  'not-picked': 'Escolha a pasta de novo pelo botão "Escolher pasta".',
  'invalid-months': 'Escolha um dos prazos da lista.',
  'invalid-options': 'Marque pelo menos um disco.',
  'apps-unavailable':
    'Não deu para ler a lista de programas instalados do Windows. Sem ela, o Sweepwise não procura nem limpa, para não sugerir a pasta de um programa. Tente de novo.',
  busy: 'Espere a busca ou a limpeza em andamento terminar.'
}

/** Transforma um erro em aviso. Erro inesperado também vai para o console (Ctrl+Shift+I). */
export function errorMessage(err: unknown, fallback: string): string {
  const code = errorCode(err)
  if (code) return ERROR_TEXT[code]
  console.error(err)
  return fallback
}

/** O aviso quando a busca de pastas paradas não termina. */
export function staleErrorMessage(err: unknown): string {
  return errorMessage(err, 'Não foi possível ler essa pasta.')
}

/** Monta o aviso depois de uma limpeza. */
export function cleanMessage(results: CleanResult[]): string {
  const freed = results.reduce((sum, r) => sum + r.freedBytes, 0)
  const wholeFailed = results.filter((r) => r.wholeItem && r.failed > 0).length
  const filesFailed = results.filter((r) => !r.wholeItem).reduce((sum, r) => sum + r.failed, 0)
  const refused = results.filter((r) => r.refused).length
  return (
    `${formatBytes(freed)} foram para a Lixeira.` +
    (wholeFailed > 0
      ? ` ${wholeFailed} item(ns) não puderam ir para a Lixeira (em uso, sem permissão, grande demais para ela ou disco sem Lixeira, como pen drive e rede). Nada foi apagado de vez.`
      : '') +
    (filesFailed > 0 ? ` ${filesFailed} arquivo(s) de cache ficaram: estavam em uso ou sem permissão.` : '') +
    (refused > 0 ? ` ${refused} item(ns) não foram limpos: mudaram depois da busca ou são protegidos. Procure de novo.` : '')
  )
}

/** Itens marcados, sem os que já estão dentro de outro item marcado. */
export function selectedItems(s: Pick<SweepwiseState, 'lists' | 'selected'>): ScanItem[] {
  return withoutNested(allItems(s).filter((i) => s.selected.includes(i.id)))
}

/**
 * Cria a store recebendo a API. O app usa a API real (ou a demo);
 * os testes passam uma API falsa e conferem o resultado.
 */
/** Troca a lista de uma aba e tira da seleção o que sumiu (de todas as abas). */
function withList(s: Pick<SweepwiseState, 'lists' | 'selected'>, tab: TabId, items: ScanItem[]) {
  const lists = { ...s.lists, [tab]: items }
  const stillThere = new Set(allItems({ lists }).map((i) => i.id))
  return { lists, selected: s.selected.filter((id) => stillThere.has(id)) }
}

export function createSweepwiseStore(sweepwiseApi: SweepwiseApi) {
  return create<SweepwiseState>()((set, get) => {
    /** Guarda o resultado da busca de uma aba. */
    function replaceList(tab: TabId, items: ScanItem[]) {
      set((s) => ({ ...withList(s, tab, items), scanned: { ...s.scanned, [tab]: true } }))
    }

    return {
      tab: 'full',
      lists: { cache: [], stale: [], full: [] },
      scanned: { cache: false, stale: false, full: false },
      folder: null,
      months: 6,
      selected: [],
      busy: null,
      message: null,
      drives: [],
      roots: [],
      minBytes: 500 * 1024 * 1024,
      progress: null,

      setTab: (tab) => set({ tab }),
      setMonths: (months) => set({ months }),
      setMinBytes: (minBytes) => set({ minBytes }),

      toggle: (id) =>
        set((s) => ({
          selected: s.selected.includes(id) ? s.selected.filter((x) => x !== id) : [...s.selected, id]
        })),

      setChecked: (ids, checked) =>
        set((s) => {
          const others = s.selected.filter((id) => !ids.includes(id))
          return { selected: checked ? [...others, ...ids] : others }
        }),

      selectOnly: (ids) => set({ selected: [...new Set(ids)] }),

      pickFolder: async () => {
        const folder = await sweepwiseApi.pickFolder()
        if (!folder || folder === get().folder) return
        // Pasta nova: os resultados da anterior somem (e saem da seleção).
        set((s) => ({ ...withList(s, 'stale', []), folder, scanned: { ...s.scanned, stale: false } }))
      },

      scanCaches: async () => {
        set({ busy: 'cache' })
        try {
          replaceList('cache', await sweepwiseApi.scanCaches())
        } catch (err) {
          set({ message: errorMessage(err, 'Não foi possível procurar os caches.') })
        } finally {
          set({ busy: null })
        }
      },

      scanStale: async () => {
        const { folder, months } = get()
        if (!folder) return
        set({ busy: 'stale' })
        try {
          replaceList('stale', await sweepwiseApi.scanStale(folder, months))
        } catch (err) {
          set({ message: staleErrorMessage(err) })
        } finally {
          set({ busy: null })
        }
      },

      loadDrives: async () => {
        const drives = await sweepwiseApi.listDrives()
        // Começa com todos os discos marcados.
        set({ drives, roots: drives.map((d) => d.root) })
      },

      toggleRoot: (root) =>
        set((s) => ({ roots: s.roots.includes(root) ? s.roots.filter((r) => r !== root) : [...s.roots, root] })),

      startFullScan: async () => {
        const { roots, months, minBytes } = get()
        if (roots.length === 0) return
        set({ busy: 'full', progress: null })
        // Enquanto a varredura roda, cada aviso de andamento vai para o estado.
        const stopListening = sweepwiseApi.onFullScanProgress((progress) => set({ progress }))
        try {
          replaceList('full', await sweepwiseApi.fullScan({ roots, months, minBytes }))
        } catch (err) {
          set({ message: errorCode(err) === 'cancelled' ? 'Varredura cancelada.' : errorMessage(err, 'A varredura parou por um erro.') })
        } finally {
          stopListening()
          set({ busy: null, progress: null })
        }
      },

      cancelScan: async () => {
        await sweepwiseApi.cancelScan()
      },

      clean: async () => {
        const items = selectedItems(get())
        if (items.length === 0) return
        set({ busy: 'clean' })
        try {
          const results = await sweepwiseApi.clean(items.map((i) => i.id))
          // Some o que foi limpo e o que estava dentro; o resto fica com o
          // tamanho certo (ver afterClean em shared/rules.ts).
          const update = (list: ScanItem[]) => afterClean(list, items, results)
          set((s) => ({
            lists: { cache: update(s.lists.cache), stale: update(s.lists.stale), full: update(s.lists.full) },
            selected: [],
            message: cleanMessage(results)
          }))
        } catch (err) {
          set({ message: errorMessage(err, 'Algo deu errado na limpeza.') })
        } finally {
          set({ busy: null })
        }
      },

      showInFolder: async (path) => {
        await sweepwiseApi.showInFolder(path)
      },

      dismissMessage: () => set({ message: null })
    }
  })
}

/** A store que o app usa. */
export const useSweepwise = createSweepwiseStore(api)
