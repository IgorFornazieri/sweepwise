// Estado global da tela com Zustand.
// Qualquer componente lê daqui com useFaxina((s) => s.algumaCoisa) e só
// redesenha quando aquela "algumaCoisa" muda.
import { create } from 'zustand'
import type { FaxinaApi, ItemKind, ScanItem } from '../../shared/types'
import { formatBytes } from '../../shared/rules'
import { api } from './api'

export interface FaxinaState {
  tab: ItemKind
  caches: ScanItem[]
  stale: ScanItem[]
  /** Já procurou pelo menos uma vez? (para mostrar "nada encontrado" só depois) */
  scanned: Record<ItemKind, boolean>
  folder: string | null
  months: number
  /** ids marcados com o checkbox */
  selected: string[]
  busy: 'scan' | 'clean' | null
  message: string | null

  setTab: (tab: ItemKind) => void
  setMonths: (months: number) => void
  toggle: (id: string) => void
  setAll: (kind: ItemKind, checked: boolean) => void
  pickFolder: () => Promise<void>
  scanCaches: () => Promise<void>
  scanStale: () => Promise<void>
  clean: () => Promise<void>
  dismissMessage: () => void
}

/** Itens marcados, das duas abas. */
export function selectedItems(s: Pick<FaxinaState, 'caches' | 'stale' | 'selected'>): ScanItem[] {
  return [...s.caches, ...s.stale].filter((i) => s.selected.includes(i.id))
}

/**
 * Cria a store recebendo a API. O app usa a API real (ou a demo);
 * os testes passam uma API falsa e conferem o resultado.
 */
export function createFaxinaStore(faxinaApi: FaxinaApi) {
  return create<FaxinaState>()((set, get) => ({
    tab: 'cache',
    caches: [],
    stale: [],
    scanned: { cache: false, stale: false },
    folder: null,
    months: 6,
    selected: [],
    busy: null,
    message: null,

    setTab: (tab) => set({ tab }),
    setMonths: (months) => set({ months }),

    toggle: (id) =>
      set((s) => ({
        selected: s.selected.includes(id) ? s.selected.filter((x) => x !== id) : [...s.selected, id]
      })),

    setAll: (kind, checked) =>
      set((s) => {
        const ids = (kind === 'cache' ? s.caches : s.stale).map((i) => i.id)
        const others = s.selected.filter((id) => !ids.includes(id))
        return { selected: checked ? [...others, ...ids] : others }
      }),

    pickFolder: async () => {
      const folder = await faxinaApi.pickFolder()
      if (folder) set({ folder })
    },

    scanCaches: async () => {
      set({ busy: 'scan' })
      try {
        const caches = await faxinaApi.scanCaches()
        set((s) => ({
          caches,
          scanned: { ...s.scanned, cache: true },
          selected: s.selected.filter((id) => !s.caches.some((i) => i.id === id))
        }))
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
        const stale = await faxinaApi.scanStale(folder, months)
        set((s) => ({
          stale,
          scanned: { ...s.scanned, stale: true },
          selected: s.selected.filter((id) => !s.stale.some((i) => i.id === id))
        }))
      } catch {
        set({ message: 'Não foi possível ler essa pasta.' })
      } finally {
        set({ busy: null })
      }
    },

    clean: async () => {
      const ids = get().selected
      if (ids.length === 0) return
      set({ busy: 'clean' })
      try {
        const results = await faxinaApi.clean(ids)
        const done = new Set(results.filter((r) => r.ok).map((r) => r.id))
        const freed = results.reduce((sum, r) => sum + r.freedBytes, 0)
        const failed = results.reduce((sum, r) => sum + r.failed, 0)
        // Item limpo pela metade (algum arquivo em uso) continua na lista, com o tamanho que sobrou.
        const update = (list: ScanItem[]) =>
          list
            .filter((i) => !done.has(i.id))
            .map((i) => {
              const r = results.find((x) => x.id === i.id)
              return r ? { ...i, sizeBytes: Math.max(0, i.sizeBytes - r.freedBytes) } : i
            })
        set((s) => ({
          caches: update(s.caches),
          stale: update(s.stale),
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
  }))
}

/** A store que o app usa. */
export const useFaxina = createFaxinaStore(api)
