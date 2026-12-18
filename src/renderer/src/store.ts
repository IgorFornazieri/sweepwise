// Estado global da tela com Zustand.
// Qualquer componente lê daqui com useSweepwise((s) => s.algumaCoisa) e só
// redesenha quando aquela "algumaCoisa" muda.
import { create } from 'zustand'
import type { DriveInfo, SweepwiseApi, FullScanProgress, ScanItem } from '../../shared/types'
import { formatBytes, isInsidePath, withoutNested } from '../../shared/rules'
import { api } from './api'

/** As três abas da tela. */
export type TabId = 'cache' | 'stale' | 'full'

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
  busy: 'scan' | 'clean' | 'full' | null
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
  pickFolder: () => Promise<void>
  scanCaches: () => Promise<void>
  scanStale: () => Promise<void>
  loadDrives: () => Promise<void>
  toggleRoot: (root: string) => void
  startFullScan: () => Promise<void>
  cancelFullScan: () => Promise<void>
  clean: () => Promise<void>
  dismissMessage: () => void
}

/** Todos os itens das três abas, sem repetir (o mesmo cache pode estar em duas). */
export function allItems(s: Pick<SweepwiseState, 'lists'>): ScanItem[] {
  const seen = new Map<string, ScanItem>()
  for (const list of Object.values(s.lists)) for (const item of list) seen.set(item.id, item)
  return [...seen.values()]
}

/** Itens marcados, sem os que já estão dentro de outro item marcado. */
export function selectedItems(s: Pick<SweepwiseState, 'lists' | 'selected'>): ScanItem[] {
  return withoutNested(allItems(s).filter((i) => s.selected.includes(i.id)))
}

/**
 * Cria a store recebendo a API. O app usa a API real (ou a demo);
 * os testes passam uma API falsa e conferem o resultado.
 */
export function createSweepwiseStore(sweepwiseApi: SweepwiseApi) {
  return create<SweepwiseState>()((set, get) => {
    /** Troca a lista de uma aba e desmarca o que sumiu dela. */
    function replaceList(tab: TabId, items: ScanItem[]) {
      set((s) => {
        const lists = { ...s.lists, [tab]: items }
        const stillThere = new Set(allItems({ lists }).map((i) => i.id))
        return {
          lists,
          scanned: { ...s.scanned, [tab]: true },
          selected: s.selected.filter((id) => stillThere.has(id))
        }
      })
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

      pickFolder: async () => {
        const folder = await sweepwiseApi.pickFolder()
        if (folder) set({ folder })
      },

      scanCaches: async () => {
        set({ busy: 'scan' })
        try {
          replaceList('cache', await sweepwiseApi.scanCaches())
        } catch {
          set({ message: 'Não foi possível procurar os caches.' })
        } finally {
          set({ busy: null })
        }
      },

      scanStale: async () => {
        const { folder, months } = get()
        if (!folder) return
        set({ busy: 'scan' })
        try {
          replaceList('stale', await sweepwiseApi.scanStale(folder, months))
        } catch {
          set({ message: 'Não foi possível ler essa pasta.' })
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
          const cancelled = String(err).includes('cancelled')
          set({ message: cancelled ? 'Varredura cancelada.' : 'A varredura parou por um erro.' })
        } finally {
          stopListening()
          set({ busy: null, progress: null })
        }
      },

      cancelFullScan: async () => {
        await sweepwiseApi.cancelFullScan()
      },

      clean: async () => {
        const items = selectedItems(get())
        if (items.length === 0) return
        set({ busy: 'clean' })
        try {
          const results = await sweepwiseApi.clean(items.map((i) => i.id))
          const done = items.filter((i) => results.some((r) => r.id === i.id && r.ok))
          const freed = results.reduce((sum, r) => sum + r.freedBytes, 0)
          const failed = results.reduce((sum, r) => sum + r.failed, 0)
          // Some da lista o que foi limpo e tudo que estava dentro de uma pasta limpa.
          // Item limpo pela metade (algum arquivo em uso) fica, com o tamanho que sobrou.
          const update = (list: ScanItem[]) =>
            list
              .filter((i) => !done.some((d) => d.id === i.id || (d.kind !== 'cache' && isInsidePath(i.path, d.path))))
              .map((i) => {
                const r = results.find((x) => x.id === i.id)
                return r ? { ...i, sizeBytes: Math.max(0, i.sizeBytes - r.freedBytes) } : i
              })
          set((s) => ({
            lists: { cache: update(s.lists.cache), stale: update(s.lists.stale), full: update(s.lists.full) },
            selected: [],
            message:
              `${formatBytes(freed)} foram para a Lixeira.` +
              (failed > 0 ? ` ${failed} arquivo(s) estavam em uso e ficaram.` : '')
          }))
        } catch {
          set({ message: 'Algo deu errado na limpeza.' })
        } finally {
          set({ busy: null })
        }
      },

      dismissMessage: () => set({ message: null })
    }
  })
}

/** A store que o app usa. */
export const useSweepwise = createSweepwiseStore(api)
