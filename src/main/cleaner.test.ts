// Testa a limpeza com uma "Lixeira de mentira": nada no disco é tocado.
import { describe, expect, it, vi } from 'vitest'
import type { ScanItem } from '../shared/types'
import { cleanItems } from './cleaner'

function item(kind: ScanItem['kind'], path: string, sizeBytes = 1000): ScanItem {
  return { id: path, kind, label: path, path, sizeBytes, fileCount: 1, lastModified: 0, safety: 'safe', whatIs: '', ifDeleted: '' }
}

describe('cleanItems', () => {
  it('manda uma pasta parada inteira para a Lixeira', async () => {
    // vi.fn() cria uma função espiã: registra com o que foi chamada.
    const trash = vi.fn(async (_path: string) => {})
    const listChildren = vi.fn(async () => [])
    const [result] = await cleanItems([item('stale', 'D:\\velho')], { trash, listChildren })

    expect(trash).toHaveBeenCalledWith('D:\\velho')
    expect(listChildren).not.toHaveBeenCalled()
    expect(result).toEqual({ id: 'D:\\velho', ok: true, trashed: 1, failed: 0, freedBytes: 1000 })
  })

  it('esvazia um cache por dentro, sem apagar a pasta do cache', async () => {
    const trash = vi.fn(async (_path: string) => {})
    const listChildren = async () => ['C:\\cache\\a', 'C:\\cache\\b']
    await cleanItems([item('cache', 'C:\\cache')], { trash, listChildren })

    expect(trash.mock.calls.map((c) => c[0])).toEqual(['C:\\cache\\a', 'C:\\cache\\b'])
  })

  it('continua quando um arquivo está em uso e conta a falha', async () => {
    const trash = vi.fn(async (p: string) => {
      if (p.endsWith('b')) throw new Error('EBUSY')
    })
    const listChildren = async () => ['C:\\cache\\a', 'C:\\cache\\b']
    const [result] = await cleanItems([item('cache', 'C:\\cache', 1000)], { trash, listChildren })

    expect(result.ok).toBe(false)
    expect(result.trashed).toBe(1)
    expect(result.failed).toBe(1)
    expect(result.freedBytes).toBe(500)
  })
})
