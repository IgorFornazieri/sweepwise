// Testes das regras puras. "describe" agrupa, "it" é um caso, "expect" confere.
import { describe, expect, it } from 'vitest'
import type { CleanResult, ScanItem } from './types'
import { afterClean, describeAge, formatBytes, hasUnsafeName, isInsidePath, isProtectedPath, isStale, normalizePath, totalSize, withoutNested } from './rules'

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
    userProfile: 'C:\\Users\\igor',
    userFolders: [],
    noTouch: []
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

describe('isProtectedPath: pastas pessoais e programas (#2, #14)', () => {
  const ana = {
    windows: 'C:\\Windows',
    programFiles: [],
    userProfile: 'C:\\Users\\ana',
    userFolders: ['D:\\Fotos da Ana', 'C:\\Users\\ana\\OneDrive\\Documentos'],
    noTouch: ['C:\\Users\\ana\\OneDrive', 'D:\\Epic Games\\JogoX']
  }

  it('protege Imagens, Vídeos e Músicas no lugar padrão', () => {
    for (const f of ['Pictures', 'Videos', 'Music']) expect(isProtectedPath(`C:\\Users\\ana\\${f}`, ana)).toBe(true)
  })

  it('protege pastas pessoais movidas e a pasta que as contém', () => {
    expect(isProtectedPath('D:\\Fotos da Ana', ana)).toBe(true)
    expect(isProtectedPath('D:\\Fotos da Ana\\2019', ana)).toBe(false)
  })

  it('não mexe em nada do OneDrive', () => {
    expect(isProtectedPath('C:\\Users\\ana\\OneDrive', ana)).toBe(true)
    expect(isProtectedPath('C:\\Users\\ana\\OneDrive\\Documentos', ana)).toBe(true)
    expect(isProtectedPath('C:\\Users\\ana\\OneDrive\\qualquer\\coisa', ana)).toBe(true)
  })

  it('protege um programa instalado, o que tem dentro e a pasta de cima', () => {
    expect(isProtectedPath('D:\\Epic Games\\JogoX', ana)).toBe(true)
    expect(isProtectedPath('D:\\Epic Games\\JogoX\\Saved', ana)).toBe(true)
    expect(isProtectedPath('D:\\Epic Games', ana)).toBe(true)
    expect(isProtectedPath('D:\\Epic Games Velho', ana)).toBe(false)
  })

  it('isInsidePath entende a raiz de um disco', () => {
    expect(isInsidePath('C:\\Users\\ana', 'C:\\')).toBe(true)
    expect(isInsidePath('D:\\x', 'C:\\')).toBe(false)
  })
})

describe('afterClean (#9)', () => {
  const it_ = (path: string, sizeBytes: number, kind: ScanItem['kind'] = 'stale'): ScanItem => ({
    id: path, kind, label: path, path, sizeBytes, fileCount: 1, lastModified: 0, safety: 'decide', whatIs: '', ifDeleted: ''
  })
  const ok = (id: string, freedBytes: number): CleanResult => ({ id, ok: true, trashed: 1, failed: 0, freedBytes })

  it('desconta da pasta de cima o que foi limpo dentro dela', () => {
    const nm = it_('D:\\p\\node_modules', 3000, 'leftover')
    const list = afterClean([nm, it_('D:\\p', 3500)], [nm], [ok(nm.id, 3000)])
    expect(list.map((i) => [i.path, i.sizeBytes])).toEqual([['D:\\p', 500]])
  })

  it('tira o que estava dentro de uma pasta limpa', () => {
    const p = it_('D:\\p', 3500)
    expect(afterClean([p, it_('D:\\p\\node_modules', 3000, 'leftover')], [p], [ok(p.id, 3500)])).toEqual([])
  })

  it('item limpo pela metade fica com o que sobrou', () => {
    const c = it_('C:\\cache', 1000, 'cache')
    const [left] = afterClean([c], [c], [{ id: c.id, ok: false, trashed: 1, failed: 1, freedBytes: 400 }])
    expect(left.sizeBytes).toBe(600)
  })
})

describe('isProtectedPath: configurações e saves no perfil', () => {
  const s = { windows: 'C:\\Windows', programFiles: [], userProfile: 'C:\\Users\\ana', userFolders: [], noTouch: [] }
  it('protege .ssh, .aws e Saved Games, mas não pastas comuns do perfil', () => {
    expect(isProtectedPath('C:\\Users\\ana\\.ssh', s)).toBe(true)
    expect(isProtectedPath('C:\\Users\\ana\\.aws', s)).toBe(true)
    expect(isProtectedPath('C:\\Users\\ana\\Saved Games', s)).toBe(true)
    expect(isProtectedPath('C:\\Users\\ana\\Splice', s)).toBe(false)
    expect(isProtectedPath('C:\\Users\\ana\\Projetos\\.cache', s)).toBe(false)
  })
})

describe('nomes que o Windows corta ou trata como dispositivo', () => {
  it('espaço ou ponto no fim, e CON/NUL/AUX/COM1/LPT1 (com ou sem extensão)', () => {
    for (const p of ['D:\\Projeto ', 'D:\\Projeto \\src', 'D:\\fotos.', 'D:\\nul', 'D:\\x\\con.txt', 'D:\\COM1', 'D:\\x\\lpt9.log', 'D:\\aux']) {
      expect(hasUnsafeName(p), p).toBe(true)
    }
  })
  it('nomes comuns passam', () => {
    for (const p of ['D:\\Projeto', 'D:\\.git', 'D:\\x\\.vscode', 'D:\\console', 'D:\\nula', 'D:\\com10', 'D:\\a b\\c', 'D:\\']) {
      expect(hasUnsafeName(p), p).toBe(false)
    }
  })
  it('isProtectedPath recusa esses caminhos', () => {
    const sys = { windows: 'C:\\Windows', programFiles: [], userProfile: 'C:\\Users\\ana', userFolders: [], noTouch: [] }
    expect(isProtectedPath('D:\\Projeto ', sys)).toBe(true)
    expect(isProtectedPath('D:\\Projeto', sys)).toBe(false)
  })
})
