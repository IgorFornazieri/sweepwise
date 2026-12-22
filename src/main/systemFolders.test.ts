// A lista do que é protegido, montada a partir do ambiente (sem Electron).
import { describe, expect, it } from 'vitest'
import { isProtectedPath } from '../shared/rules'
import { buildSystemFolders, type SystemInputs } from './systemFolders'

function inputs(over: Partial<SystemInputs> = {}): SystemInputs {
  return {
    env: { USERPROFILE: 'C:\\Users\\ana', WINDIR: 'C:\\Windows', ProgramFiles: 'C:\\Program Files', OneDrive: 'C:\\Users\\ana\\OneDrive' },
    getPath: (name) => (name === 'documents' ? 'D:\\Documentos' : null),
    appDirs: ['D:\\Jogos\\JogoX', 'C:\\Users\\ana', 'D:\\'],
    realpath: async (p) => p,
    ...over
  }
}

describe('buildSystemFolders', () => {
  it('junta Windows, programas, OneDrive e as pastas pessoais movidas', async () => {
    const sys = await buildSystemFolders(inputs())
    expect(sys.userProfile).toBe('C:\\Users\\ana')
    expect(sys.userFolders).toContain('D:\\Documentos')
    expect(sys.noTouch).toContain('C:\\Users\\ana\\OneDrive')
    expect(sys.noTouch).toContain('D:\\Jogos\\JogoX')
  })

  it('ignora "programa instalado" que contém o perfil ou uma pasta pessoal (travaria tudo)', async () => {
    const sys = await buildSystemFolders(inputs())
    expect(sys.noTouch).not.toContain('C:\\Users\\ana')
    expect(sys.noTouch).not.toContain('D:\\')
  })

  it('OneDrive movido com junção: protege também o caminho real (#54)', async () => {
    const sys = await buildSystemFolders(
      inputs({ realpath: async (p) => (p === 'C:\\Users\\ana\\OneDrive' ? 'D:\\Nuvem' : p) })
    )
    expect(isProtectedPath('D:\\Nuvem\\Documentos', sys)).toBe(true)
  })
})
