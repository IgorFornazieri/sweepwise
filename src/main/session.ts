// O "estado da sessão" do processo principal e as regras de cada pedido da
// tela, sem Electron: o ipc.ts só liga os canais a estas funções. Assim os
// testes (session.test.ts) exercitam as travas de verdade, com uma Lixeira falsa.
import type { CleanResult, FullScanOptions, FullScanProgress, ScanItem, TabId } from '../shared/types'
import { afterClean, isInsidePath, normalizePath, type SystemFolders } from '../shared/rules'
import { appError } from '../shared/errors'
import { assertSearchable, scanCaches, scanStale, type FoundCache } from './scanner'
import { fullScan } from './fullScan'
import { cleanItems } from './cleaner'
import { cleanableItems } from './cleanPlan'
import { unchangedSinceScan } from './changeGuard'
import { parseFullScanOptions, parseIds, parseMonths } from './validate'

export interface SessionDeps {
  /** O que é protegido neste PC. Rejeita (apps-unavailable) se não der para montar. */
  systemFolders: () => Promise<SystemFolders>
  knownCaches: () => FoundCache[]
  downloadsDir: () => string | null
  realpath: (path: string) => Promise<string>
  trash: (path: string) => Promise<void>
  listChildren: (dir: string) => Promise<string[]>
  sizeOf: (path: string) => Promise<number>
}

export type Session = ReturnType<typeof createSession>

export function createSession(deps: SessionDeps) {
  // Só pode ser limpo o que apareceu numa busca. Cada aba guarda só o
  // resultado da última busca dela: uma busca nova substitui a anterior.
  const found: Record<TabId, Map<string, ScanItem>> = { cache: new Map(), stale: new Map(), full: new Map() }
  // Pastas que o usuário escolheu na janela do Windows (caminho real).
  const picked = new Set<string>()
  // A busca em andamento (para cancelar) e a limpeza em andamento: uma coisa por vez.
  let running: AbortController | null = null
  let cleaning = false

  const cachePaths = () => new Set(deps.knownCaches().map((c) => normalizePath(c.path)))

  /** Tudo que pode ser limpo agora, de todas as abas. */
  function allowed(): Map<string, ScanItem> {
    return new Map([...found.cache, ...found.stale, ...found.full])
  }

  /**
   * Guarda o resultado de uma aba. Para cada item com guard, guarda também o
   * caminho real de agora: na hora de limpar, se ele levar a outro lugar
   * (junção trocada), a limpeza é recusada. Item que já sumiu sai da lista.
   */
  async function remember(tab: TabId, items: ScanItem[]): Promise<ScanItem[]> {
    const kept: ScanItem[] = []
    for (const item of items) {
      if (!item.guard) {
        kept.push(item)
        continue
      }
      const real = await deps.realpath(item.path).catch(() => null)
      if (real) kept.push({ ...item, guard: { ...item.guard, real } })
    }
    found[tab] = new Map(kept.map((item) => [item.id, item]))
    return kept
  }

  async function systemFolders(): Promise<SystemFolders> {
    try {
      return await deps.systemFolders()
    } catch {
      throw appError('apps-unavailable')
    }
  }

  /** Começa uma busca. Uma busca nova cancela a anterior; durante uma limpeza, nenhuma começa. */
  function startRun(): AbortController {
    if (cleaning) throw appError('busy')
    running?.abort()
    running = new AbortController()
    return running
  }

  function endRun(controller: AbortController) {
    if (running === controller) running = null
  }

  return {
    async scanCaches(): Promise<ScanItem[]> {
      if (cleaning) throw appError('busy')
      return remember('cache', await scanCaches(deps.knownCaches()))
    },

    /** A pasta escolhida na janela do Windows: guarda e devolve o caminho real. */
    async registerPicked(path: string): Promise<string> {
      const real = await deps.realpath(path)
      picked.add(normalizePath(real))
      return real
    },

    async scanStale(folder: unknown, months: unknown): Promise<ScanItem[]> {
      if (typeof folder !== 'string' || !picked.has(normalizePath(folder))) throw appError('not-picked')
      const m = parseMonths(months)
      const controller = startRun()
      try {
        const sys = await systemFolders()
        await assertSearchable(folder, sys)
        const items = await scanStale(folder, m, sys, { signal: controller.signal, cachePaths: cachePaths() })
        return await remember('stale', items)
      } finally {
        endRun(controller)
      }
    },

    async fullScan(options: unknown, onProgress: (p: FullScanProgress) => void): Promise<ScanItem[]> {
      const opts: FullScanOptions = parseFullScanOptions(options)
      const controller = startRun()
      try {
        const items = await fullScan(opts, {
          sys: await systemFolders(),
          caches: deps.knownCaches(),
          downloadsDir: deps.downloadsDir(),
          signal: controller.signal,
          onProgress
        })
        return await remember('full', items)
      } finally {
        endRun(controller)
      }
    },

    cancel(): void {
      running?.abort()
    },

    /** Todo id pedido volta com um resultado (os que não foram limpos, como recusados). */
    async clean(ids: unknown): Promise<CleanResult[]> {
      if (running || cleaning) throw appError('busy')
      const asked = parseIds(ids)
      cleaning = true
      try {
        const sys = await systemFolders()
        const caches = cachePaths()
        const items = cleanableItems(asked, allowed(), sys, caches)
        const results = await cleanItems(items, {
          trash: deps.trash,
          listChildren: deps.listChildren,
          sizeOf: deps.sizeOf,
          unchanged: (item) => unchangedSinceScan(item, { sys, cachePaths: caches })
        })
        // O que foi limpo sai da lista; o que sobrou fica com o tamanho certo,
        // e as pastas que continham algo limpo perdem o espaço liberado.
        const known = allowed()
        for (const tab of ['cache', 'stale', 'full'] as const) {
          found[tab] = new Map(afterClean([...found[tab].values()], items, results).map((i) => [i.id, i]))
        }
        // Pedido que não foi limpo nem estava dentro de algo limpo (desconhecido
        // ou protegido): volta como recusado, para a tela explicar em vez de sumir.
        for (const id of asked) {
          if (results.some((r) => r.id === id)) continue
          const item = known.get(id)
          const covered = item !== undefined && items.some((i) => isInsidePath(item.path, i.path))
          if (!covered) results.push({ id, ok: false, trashed: 0, failed: 0, freedBytes: 0, refused: true })
        }
        return results
      } finally {
        cleaning = false
      }
    },

    /** Só abre no Explorer o que apareceu numa busca. */
    canShow(path: unknown): path is string {
      return typeof path === 'string' && allowed().has(path)
    }
  }
}
