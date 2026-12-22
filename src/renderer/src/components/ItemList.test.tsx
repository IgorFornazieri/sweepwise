// @vitest-environment jsdom
// A linha acima liga um "navegador de mentira" (jsdom) só para este arquivo,
// para o React conseguir desenhar o componente durante o teste.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ScanItem } from '../../../shared/types'
import { ItemList } from './ItemList'

afterEach(cleanup)

const items: ScanItem[] = [
  { id: 'a', kind: 'cache', label: 'Cache do npm', path: 'C:\\npm', sizeBytes: 2048, fileCount: 3, lastModified: 0,
    safety: 'caution', whatIs: 'Pacotes baixados.', ifDeleted: 'Baixa de novo.' }
]

describe('ItemList', () => {
  it('mostra o nome e o tamanho do item', () => {
    render(<ItemList items={items} selected={[]} onToggle={() => {}} now={0} />)
    expect(screen.getByText('Cache do npm')).toBeTruthy()
    expect(screen.getByText('2 KB')).toBeTruthy()
  })

  it('avisa quando o usuário clica no checkbox', () => {
    const onToggle = vi.fn()
    render(<ItemList items={items} selected={[]} onToggle={onToggle} now={0} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Cache do npm/ }))
    expect(onToggle).toHaveBeenCalledWith('a')
  })

  it('a linha anuncia se o item está marcado (leitor de tela) (#60)', () => {
    render(<ItemList items={items} selected={['a']} onToggle={() => {}} now={0} />)
    expect(screen.getByRole('checkbox', { name: /Cache do npm/ }).getAttribute('aria-checked')).toBe('true')
  })
})

describe('ItemList: explicações', () => {
  it('mostra a etiqueta de segurança e o que acontece se apagar', () => {
    render(<ItemList items={items} selected={[]} onToggle={() => {}} now={0} />)
    expect(screen.getByText('Atenção')).toBeTruthy()
    expect(screen.getByText(/Se apagar: Baixa de novo\./)).toBeTruthy()
  })
})
