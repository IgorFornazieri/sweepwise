// Testes das regras puras. "describe" agrupa, "it" é um caso, "expect" confere.
import { describe, expect, it } from 'vitest'
import { describeAge, formatBytes, isInsidePath, isProtectedPath, isStale, normalizePath, totalSize, withoutNested } from './rules'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 1)

describe('isStale', () => {
  it('considera parada uma pasta sem mudanças há mais tempo que o limite', () => {
    expect(isStale(NOW - 200 * DAY, NOW, 6)).toBe(true)
  })
  it('não considera parada uma pasta mexida recentemente', () => {
    expect(isStale(NOW - 10 * DAY, NOW, 6)).toBe(false)
  })
})

describe('formatBytes', () => {
  it('formata no padrão brasileiro', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1536)).toBe('1,5 KB')
    expect(formatBytes(5 * 1024 ** 3)).toBe('5 GB')
  })
})

describe('describeAge', () => {
  it('escreve a idade por extenso', () => {
    expect(describeAge(NOW, NOW)).toBe('hoje')
    expect(describeAge(NOW - 45 * DAY, NOW)).toBe('há 1 mês')
    expect(describeAge(NOW - 800 * DAY, NOW)).toBe('há 2 anos')
  })
})

describe('isProtectedPath', () => {
  const sys = {
    windows: 'C:\\Windows',
    programFiles: ['C:\\Program Files', 'C:\\Program Files (x86)'],
    userProfile: 'C:\\Users\\igor'
  }

  it('protege a raiz do disco, o Windows e os Arquivos de Programas', () => {
    expect(isProtectedPath('C:\\', sys)).toBe(true)
    expect(isProtectedPath('d:', sys)).toBe(true)
    expect(isProtectedPath('C:\\Windows\\System32', sys)).toBe(true)
    expect(isProtectedPath('c:/program files/App', sys)).toBe(true)
  })

  it('protege as pastas principais do usuário, mas não o que está dentro delas', () => {
    expect(isProtectedPath('C:\\Users\\igor', sys)).toBe(true)
    expect(isProtectedPath('C:\\Users\\igor\\Downloads\\', sys)).toBe(true)
    expect(isProtectedPath('C:\\Users\\igor\\Downloads\\instalador-velho', sys)).toBe(false)
  })

  it('protege C:\\Users e o perfil de qualquer usuário', () => {
    expect(isProtectedPath('C:\\Users', sys)).toBe(true)
    expect(isProtectedPath('C:\\Users\\Public', sys)).toBe(true)
    expect(isProtectedPath('C:\\Users\\Public\\Videos\\velho', sys)).toBe(false)
  })

  it('não se confunde com nomes parecidos', () => {
    expect(isProtectedPath('C:\\WindowsBackup', sys)).toBe(false)
  })
})

describe('utilitários', () => {
  it('normaliza caminhos', () => {
    expect(normalizePath('C:/Users/Igor/')).toBe('c:\\users\\igor')
  })
  it('soma tamanhos', () => {
    expect(totalSize([{ sizeBytes: 2 }, { sizeBytes: 3 }])).toBe(5)
  })
})

describe('withoutNested', () => {
  it('tira o que já está dentro de outro item', () => {
    const items = [{ path: 'D:\\proj\\velho\\node_modules' }, { path: 'D:\\proj\\velho' }, { path: 'D:\\proj\\velhoX' }]
    expect(withoutNested(items).map((i) => i.path)).toEqual(['D:\\proj\\velho', 'D:\\proj\\velhoX'])
    expect(isInsidePath('D:\\proj\\velhoX', 'D:\\proj\\velho')).toBe(false)
  })
})
