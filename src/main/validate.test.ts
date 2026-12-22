// O que chega da tela pelo IPC é conferido antes de qualquer coisa.
import { describe, expect, it } from 'vitest'
import { parseDriveRoot, parseFullScanOptions, parseIds, parseMonths } from './validate'

describe('validate', () => {
  it('aceita só os prazos da tela', () => {
    expect(parseMonths(6)).toBe(6)
    expect(() => parseMonths(5)).toThrow('invalid-months')
    expect(() => parseMonths('6')).toThrow('invalid-months')
  })

  it('aceita raízes de disco em maiúscula ou minúscula, e mais nada (#50)', () => {
    expect(parseDriveRoot('c:\\')).toBe('C:\\')
    expect(parseDriveRoot('D:\\')).toBe('D:\\')
    expect(parseDriveRoot('D:\\Pasta')).toBeNull()
    expect(parseDriveRoot(42)).toBeNull()
  })

  it('confere as opções da varredura completa e tira discos repetidos', () => {
    expect(parseFullScanOptions({ roots: ['c:\\', 'C:\\', 'x'], months: 12, minBytes: 0 })).toEqual({ roots: ['C:\\'], months: 12, minBytes: 0 })
    expect(() => parseFullScanOptions({ roots: [], months: 12, minBytes: 0 })).toThrow('invalid-options')
    expect(() => parseFullScanOptions({ roots: ['C:\\'], months: 12, minBytes: -1 })).toThrow('invalid-options')
    expect(() => parseFullScanOptions(null)).toThrow('invalid-options')
  })

  it('ids: só textos, sem repetir', () => {
    expect(parseIds(['a', 'a', 3, null, 'b'])).toEqual(['a', 'b'])
    expect(parseIds('a')).toEqual([])
  })
})
