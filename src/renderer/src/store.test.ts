// Testa a store do Zustand com a API de demonstração (sem espera).
// Não precisa desenhar tela: chamamos as ações e olhamos o estado.
import { describe, expect, it } from 'vitest'
import { createDemoApi } from './demoApi'
import { createFaxinaStore, selectedItems } from './store'

function setup() {
  const store = createFaxinaStore(createDemoApi(Date.now(), 0))
  return store
}

describe('store', () => {
  it('procura caches e guarda o resultado', async () => {
    const store = setup()
    await store.getState().scanCaches()
    const s = store.getState()
    expect(s.caches.length).toBeGreaterThan(0)
    expect(s.scanned.cache).toBe(true)
    expect(s.busy).toBeNull()
  })

  it('marca e desmarca itens', async () => {
    const store = setup()
    await store.getState().scanCaches()
    const [first] = store.getState().caches
    store.getState().toggle(first.id)
    expect(store.getState().selected).toEqual([first.id])
    store.getState().toggle(first.id)
    expect(store.getState().selected).toEqual([])
  })

  it('limpa os marcados, tira da lista e avisa quanto liberou', async () => {
    const store = setup()
    await store.getState().scanCaches()
    store.getState().setAll('cache', true)
    expect(selectedItems(store.getState()).length).toBe(store.getState().caches.length)

    await store.getState().clean()
    const s = store.getState()
    expect(s.caches).toEqual([])
    expect(s.selected).toEqual([])
    expect(s.message).toContain('foram para a Lixeira')
  })

  it('filtra pastas paradas pelo número de meses', async () => {
    const store = setup()
    await store.getState().pickFolder()
    store.getState().setMonths(24)
    await store.getState().scanStale()
    const longos = store.getState().stale.length
    store.getState().setMonths(3)
    await store.getState().scanStale()
    expect(store.getState().stale.length).toBeGreaterThan(longos)
  })
})
