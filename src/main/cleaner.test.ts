// Testa a limpeza com uma "Lixeira de mentira": nada no disco é tocado.
import { describe, expect, it, vi } from 'vitest'
import type { ScanItem } from '../shared/types'
import { cleanItems, type CleanDeps } from './cleaner'

function item(kind: ScanItem['kind'], path: string, sizeBytes = 1000): ScanItem {
  return { id: path, kind, label: path, path, sizeBytes, fileCount: 1, lastModified: 0, safety: 'safe', whatIs: '', ifDeleted: '' }
}

/** Dependências falsas: cada caminho tem um tamanho conhecido. */
function deps(over: Partial<CleanDeps> = {}, sizes: Record<string, number> = {}): CleanDeps {
  return {
    trash: vi.fn(async (_path: string) => {}),
    listChildren: vi.fn(async () => []),
    sizeOf: async (p) => sizes[p] ?? 0,
    unchanged: async () => true,
    ...over
  }
}

describe('cleanItems', () => {
  it('manda uma pasta parada inteira para a Lixeira', async () => {
    // vi.fn() cria uma função espiã: registra com o que foi chamada.
    const d = deps()
    const [result] = await cleanItems([item('stale', 'D:\\velho')], d)

    expect(d.trash).toHaveBeenCalledWith('D:\\velho')
    expect(d.listChildren).not.toHaveBeenCalled()
    expect(result).toEqual({ id: 'D:\\velho', ok: true, trashed: 1, failed: 0, freedBytes: 1000, wholeItem: true })
  })

  it('esvazia um cache por dentro, sem apagar a pasta do cache', async () => {
    const d = deps({ listChildren: async () => ['C:\\cache\\a', 'C:\\cache\\b'] })
    await cleanItems([item('cache', 'C:\\cache')], d)

    expect(vi.mocked(d.trash).mock.calls.map((c) => c[0])).toEqual(['C:\\cache\\a', 'C:\\cache\\b'])
  })

  it('conta só o tamanho do que foi mesmo para a Lixeira (#8)', async () => {
    // "a" é grande e está em uso; "b" é pequeno e sai.
    const d = deps(
      {
        listChildren: async () => ['C:\\cache\\a', 'C:\\cache\\b'],
        trash: vi.fn(async (p: string) => {
          if (p.endsWith('a')) throw new Error('EBUSY')
        })
      },
      { 'C:\\cache\\a': 100_000, 'C:\\cache\\b': 10 }
    )
    const [result] = await cleanItems([item('cache', 'C:\\cache', 100_010)], d)

    expect(result.ok).toBe(false)
    expect(result.trashed).toBe(1)
    expect(result.failed).toBe(1)
    expect(result.freedBytes).toBe(10)
  })

  it('cache que não pôde ser lido é falha, não "limpo" (#7)', async () => {
    const eperm = Object.assign(new Error('EPERM'), { code: 'EPERM' })
    const d = deps({ listChildren: async () => Promise.reject(eperm) })
    const [result] = await cleanItems([item('cache', 'C:\\cache')], d)

    expect(result.ok).toBe(false)
    expect(result.failed).toBe(1)
    expect(result.freedBytes).toBe(0)
  })

  it('cache que já não existe conta como limpo', async () => {
    const enoent = Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
    const [result] = await cleanItems([item('cache', 'C:\\sumiu')], deps({ listChildren: async () => Promise.reject(enoent) }))
    expect(result.ok).toBe(true)
  })

  it('recusa uma pasta que mudou depois da varredura, sem mexer nela (#4)', async () => {
    const d = deps({ unchanged: async () => false })
    const [result] = await cleanItems([item('stale', 'D:\\velho')], d)

    expect(d.trash).not.toHaveBeenCalled()
    expect(result).toMatchObject({ ok: false, refused: true, freedBytes: 0 })
  })

  it('pasta que não foi para a Lixeira conta como item inteiro que ficou (#67)', async () => {
    const d = deps({ trash: vi.fn(async () => Promise.reject(new Error('EBUSY'))) })
    const [result] = await cleanItems([item('stale', 'D:\\velho')], d)
    expect(result).toMatchObject({ ok: false, failed: 1, wholeItem: true })
  })

  it('confere todos os itens antes de mandar o primeiro para a Lixeira', async () => {
    const order: string[] = []
    const d = deps({
      unchanged: async (i) => {
        order.push('confere ' + i.path)
        return true
      },
      trash: vi.fn(async (p: string) => {
        order.push('lixeira ' + p)
      })
    })
    await cleanItems([item('leftover', 'D:\\p\\a\\node_modules'), item('leftover', 'D:\\p\\b\\node_modules')], d)
    expect(order).toEqual([
      'confere D:\\p\\a\\node_modules',
      'confere D:\\p\\b\\node_modules',
      'lixeira D:\\p\\a\\node_modules',
      'lixeira D:\\p\\b\\node_modules'
    ])
  })

  it('confere também o lugar dos caches: se mudou, não esvazia nada', async () => {
    const listChildren = vi.fn(async () => ['C:\\cache\\a'])
    const d = deps({ unchanged: async () => false, listChildren })
    const [result] = await cleanItems([item('cache', 'C:\\cache')], d)
    expect(listChildren).not.toHaveBeenCalled()
    expect(d.trash).not.toHaveBeenCalled()
    expect(result).toMatchObject({ ok: false, refused: true })
    expect(result.wholeItem).toBeUndefined()
  })
})
