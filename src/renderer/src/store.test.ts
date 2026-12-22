// Testa a store do Zustand com a API de demonstração (sem espera).
// Não precisa desenhar tela: chamamos as ações e olhamos o estado.
import { describe, expect, it, vi } from 'vitest'
import { appError } from '../../shared/errors'
import { createDemoApi } from './demoApi'
import { cleanMessage, createSweepwiseStore, selectedItems, staleErrorMessage } from './store'

function setup() {
  const store = createSweepwiseStore(createDemoApi(Date.now(), 0))
  return store
}

describe('store', () => {
  it('procura caches e guarda o resultado', async () => {
    const store = setup()
    await store.getState().scanCaches()
    const s = store.getState()
    expect(s.lists.cache.length).toBeGreaterThan(0)
    expect(s.scanned.cache).toBe(true)
    expect(s.busy).toBeNull()
  })

  it('marca e desmarca itens', async () => {
    const store = setup()
    await store.getState().scanCaches()
    const [first] = store.getState().lists.cache
    store.getState().toggle(first.id)
    expect(store.getState().selected).toEqual([first.id])
    store.getState().toggle(first.id)
    expect(store.getState().selected).toEqual([])
  })

  it('limpa os marcados, tira da lista e avisa quanto liberou', async () => {
    const store = setup()
    await store.getState().scanCaches()
    const ids = store.getState().lists.cache.map((i) => i.id)
    store.getState().setChecked(ids, true)
    expect(selectedItems(store.getState()).length).toBe(ids.length)

    await store.getState().clean()
    const s = store.getState()
    expect(s.lists.cache).toEqual([])
    expect(s.selected).toEqual([])
    expect(s.message).toContain('foram para a Lixeira')
  })

  it('pede as pastas paradas com o prazo escolhido (#61)', async () => {
    const api = createDemoApi(Date.now(), 0)
    const scanStale = vi.spyOn(api, 'scanStale')
    const store = createSweepwiseStore(api)
    await store.getState().pickFolder()
    store.getState().setMonths(24)
    await store.getState().scanStale()
    expect(scanStale).toHaveBeenCalledWith(store.getState().folder, 24)
  })
})

describe('store: varredura completa', () => {
  it('lista os discos e começa com todos marcados', async () => {
    const store = setup()
    await store.getState().loadDrives()
    expect(store.getState().roots).toEqual(['C:\\', 'D:\\'])
  })

  it('recebe o andamento e o resultado, só dos discos marcados', async () => {
    const store = setup()
    await store.getState().loadDrives()
    store.getState().toggleRoot('C:\\')
    const seen: number[] = []
    const unsubscribe = store.subscribe((s) => s.progress && seen.push(s.progress.files))
    await store.getState().startFullScan()
    unsubscribe()

    const s = store.getState()
    expect(seen.length).toBeGreaterThan(0)
    expect(s.lists.full.length).toBeGreaterThan(0)
    expect(s.lists.full.every((i) => i.path.startsWith('D:\\'))).toBe(true)
    expect(s.busy).toBeNull()
    expect(s.progress).toBeNull()
  })

  it('a demonstração traz em cada sugestão o que é e o que acontece se apagar (#61)', async () => {
    const store = setup()
    await store.getState().loadDrives()
    await store.getState().startFullScan()
    for (const item of store.getState().lists.full) {
      expect(item.whatIs.length).toBeGreaterThan(0)
      expect(item.ifDeleted.length).toBeGreaterThan(0)
    }
  })

  it('cancelar avisa e não guarda resultado', async () => {
    const store = createSweepwiseStore(createDemoApi(Date.now(), 30))
    await store.getState().loadDrives()
    const running = store.getState().startFullScan()
    await store.getState().cancelScan()
    await running
    expect(store.getState().message).toBe('Varredura cancelada.')
    expect(store.getState().scanned.full).toBe(false)
  })

  it('o mesmo cache em duas abas conta uma vez só', async () => {
    const store = setup()
    await store.getState().scanCaches()
    await store.getState().loadDrives()
    await store.getState().startFullScan()
    const id = store.getState().lists.cache[0].id
    store.getState().toggle(id)
    expect(selectedItems(store.getState())).toHaveLength(1)
  })
})

describe('store: casos da revisão', () => {
  it('"Marcar só os seguros" desmarca o resto (#3)', async () => {
    const store = setup()
    await store.getState().loadDrives()
    await store.getState().startFullScan()
    const items = store.getState().lists.full
    const decide = items.find((i) => i.safety === 'decide')!
    const safeIds = items.filter((i) => i.safety === 'safe').map((i) => i.id)
    store.getState().toggle(decide.id)
    store.getState().selectOnly(safeIds)
    expect(store.getState().selected).toEqual(safeIds)
  })

  it('trocar de pasta limpa os resultados da anterior (#10)', async () => {
    let n = 0
    const api = createDemoApi(Date.now(), 0)
    api.pickFolder = async () => `D:\\Pasta${++n}`
    const store = createSweepwiseStore(api)
    await store.getState().pickFolder()
    await store.getState().scanStale()
    const first = store.getState().lists.stale[0]
    store.getState().toggle(first.id)

    await store.getState().pickFolder()
    const s = store.getState()
    expect(s.folder).toBe('D:\\Pasta2')
    expect(s.lists.stale).toEqual([])
    expect(s.scanned.stale).toBe(false)
    expect(s.selected).toEqual([])
  })

  it('a busca de pastas paradas pode ser cancelada (#16)', async () => {
    const store = createSweepwiseStore(createDemoApi(Date.now(), 40))
    await store.getState().pickFolder()
    const running = store.getState().scanStale()
    expect(store.getState().busy).toBe('stale')
    await store.getState().cancelScan()
    await running
    expect(store.getState().message).toBe('Busca cancelada.')
    expect(store.getState().busy).toBeNull()
  })

  it('o aviso separa arquivos de cache que ficaram, itens inteiros que ficaram e recusados (#67)', () => {
    const msg = cleanMessage([
      { id: 'a', ok: false, trashed: 1, failed: 2, freedBytes: 1024 },
      { id: 'c', ok: false, trashed: 0, failed: 1, freedBytes: 0, wholeItem: true },
      { id: 'b', ok: false, trashed: 0, failed: 0, freedBytes: 0, refused: true }
    ])
    expect(msg).toContain('1 KB foram para a Lixeira')
    expect(msg).toContain('2 arquivo(s) de cache ficaram')
    expect(msg).toContain('1 item(ns) não puderam ir para a Lixeira')
    expect(msg).toContain('1 item(ns) não foram limpos')
  })
})

describe('store: aviso de Pastas paradas', () => {
  it('reconhece os códigos de erro do processo principal', () => {
    const viaIpc = (code: Parameters<typeof appError>[0]) =>
      new Error(`Error invoking remote method 'stale:scan': ${appError(code).message}`)
    expect(staleErrorMessage(viaIpc('inside-project'))).toContain('faz parte de um projeto')
    expect(staleErrorMessage(viaIpc('cancelled'))).toBe('Busca cancelada.')
    expect(staleErrorMessage(viaIpc('not-picked'))).toContain('Escolher pasta')
  })

  it('um erro de disco com "cancelled" no caminho não vira "Busca cancelada" (#44)', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const err = new Error("EACCES: permission denied, scandir 'D:\\backup-cancelled'")
    expect(staleErrorMessage(err)).toBe('Não foi possível ler essa pasta.')
  })
})
