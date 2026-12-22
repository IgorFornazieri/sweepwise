// @vitest-environment jsdom
// Testes de tela: a janela de confirmação e o botão Cancelar de Pastas paradas.
// Os componentes leem a store global; cada teste escreve nela o estado que quer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ScanItem } from '../../../shared/types'
import { useSweepwise } from '../store'
import { SummaryBar } from './SummaryBar'
import { StalePanel } from './StalePanel'

const initial = useSweepwise.getState()
beforeEach(() => useSweepwise.setState(initial, true))
afterEach(cleanup)

function item(id: string, label: string, safety: ScanItem['safety'], sizeBytes: number): ScanItem {
  return { id, kind: 'stale', label, path: `D:\\${id}`, sizeBytes, fileCount: 1, lastModified: 0, safety, whatIs: '', ifDeleted: '' }
}

describe('SummaryBar', () => {
  it('a confirmação lista pelo nome os itens "Você decide"', async () => {
    useSweepwise.setState({
      lists: { cache: [], stale: [], full: [item('a', 'Cache seguro', 'safe', 1024), item('b', 'Fotos 2019', 'decide', 2048)] },
      selected: ['a', 'b']
    })
    render(<SummaryBar />)
    fireEvent.click(screen.getByRole('button', { name: /Mover para a Lixeira/ }))

    const dialog = await screen.findByRole('dialog', { name: /Mover/ })
    expect(within(dialog).getByText('Fotos 2019')).toBeTruthy()
    expect(within(dialog).queryByText('Cache seguro')).toBeNull()
    expect(within(dialog).getByText(/Mover 3 KB para a Lixeira\?/)).toBeTruthy()
  })

  it('confirmar chama a limpeza', async () => {
    const clean = vi.fn(async () => {})
    useSweepwise.setState({ lists: { cache: [], stale: [], full: [item('a', 'Cache', 'safe', 10)] }, selected: ['a'], clean })
    render(<SummaryBar />)
    fireEvent.click(screen.getByRole('button', { name: /Mover para a Lixeira/ }))
    const dialog = await screen.findByRole('dialog', { name: /Mover/ })
    fireEvent.click(within(dialog).getByRole('button', { name: /Mover para a Lixeira/ }))
    expect(clean).toHaveBeenCalledOnce()
  })
})

describe('StalePanel', () => {
  it('mostra Cancelar durante a busca e chama o cancelamento', () => {
    const cancelScan = vi.fn(async () => {})
    useSweepwise.setState({ folder: 'D:\\Projetos', busy: 'stale', cancelScan })
    render(<StalePanel />)
    expect(screen.queryByRole('button', { name: /Procurar/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/ }))
    expect(cancelScan).toHaveBeenCalledOnce()
  })

  it('fora da busca mostra Procurar, desligado até escolher uma pasta', () => {
    render(<StalePanel />)
    const procurar = screen.getByRole('button', { name: /Procurar/ }) as HTMLButtonElement
    expect(procurar.disabled).toBe(true)
  })
})
