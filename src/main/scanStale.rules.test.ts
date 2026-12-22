// Pastas paradas segue as mesmas regras da varredura completa.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { SystemFolders } from '../shared/rules'
import { assertSearchable, isInSkippedArea, scanStale } from './scanner'
import { file, folder, removeRoot, tempRoot, testSys } from './testFs'

let root: string
beforeEach(async () => {
  root = await tempRoot('sweepwise-paradas-')
})
afterEach(() => removeRoot(root))

const labels = async (folder = root, sys: SystemFolders = testSys()) => (await scanStale(folder, 6, sys)).map((i) => i.label)

describe('scanStale: mesmas regras da varredura completa', () => {
  it('não sugere uma pasta que contém steamapps', async () => {
    await file(join(root, 'Jogos', 'velho.txt'), { daysAgo: 400 })
    await file(join(root, 'Jogos', 'SteamLibrary', 'steamapps', 'save.dat'), { daysAgo: 400 })
    await file(join(root, 'Fotos', 'a.jpg'), { daysAgo: 400 })
    expect(await labels()).toEqual(['Fotos'])
  })

  it('não sugere uma pasta que contém um programa instalado', async () => {
    await file(join(root, 'Epic', 'JogoX', 'jogo.pak'), { daysAgo: 400 })
    await file(join(root, 'Epic', 'leia.txt'), { daysAgo: 400 })
    expect(await labels(root, testSys({ noTouch: [join(root, 'Epic', 'JogoX')] }))).toEqual([])
  })

  it('não conta a data de node_modules, como a varredura completa (#27)', async () => {
    await file(join(root, 'app', 'package.json'), { daysAgo: 400 })
    await file(join(root, 'app', 'src', 'index.js'), { daysAgo: 400 })
    await folder(join(root, 'app', 'node_modules'), { daysAgo: 400 })
    await file(join(root, 'app', 'node_modules', 'lib', 'a.js'), { daysAgo: 1 })
    expect(await labels()).toEqual(['app'])
  })

  it('sugere um projeto inteiro', async () => {
    await file(join(root, 'Projeto', '.git', 'HEAD'), { daysAgo: 400 })
    await file(join(root, 'Projeto', 'Assets', 'a.png'), { daysAgo: 400 })
    expect(await labels()).toEqual(['Projeto'])
  })

  it('avisa quando a pasta parada tem programas (.exe) dentro', async () => {
    await file(join(root, 'Portatil', 'app.exe'), { daysAgo: 400 })
    await file(join(root, 'Fotos', 'a.jpg'), { daysAgo: 400 })
    const items = await scanStale(root, 6, testSys())
    expect(items.find((i) => i.label === 'Portatil')?.whatIs).toContain('programas (.exe)')
    expect(items.find((i) => i.label === 'Fotos')?.whatIs).not.toContain('.exe')
  })
})

describe('assertSearchable: projetos (#61)', () => {
  it('recusa a raiz de um projeto git e qualquer pasta dentro dele', async () => {
    await file(join(root, 'Projeto', '.git', 'HEAD'), { daysAgo: 400 })
    await file(join(root, 'Projeto', 'Assets', 'a.png'), { daysAgo: 400 })
    await expect(assertSearchable(join(root, 'Projeto'), testSys())).rejects.toThrow('inside-project')
    await expect(assertSearchable(join(root, 'Projeto', 'Assets'), testSys())).rejects.toThrow('inside-project')
  })

  it('recusa um pacote de um monorepo (package.json com "workspaces") (#23)', async () => {
    await file(join(root, 'loja', 'package.json'))
    await writeFile(join(root, 'loja', 'package.json'), '{"workspaces":["*"]}')
    await file(join(root, 'loja', 'frontend', 'package.json'), { daysAgo: 400 })
    await expect(assertSearchable(join(root, 'loja', 'frontend'), testSys())).rejects.toThrow('inside-project')
  })

  it('aceita a pasta de cima dos projetos', async () => {
    await file(join(root, 'Projeto', '.git', 'HEAD'), { daysAgo: 400 })
    await expect(assertSearchable(root, testSys())).resolves.toBeUndefined()
  })

  it('ignora um .git no perfil do usuário (dotfiles versionados) (#26)', async () => {
    await file(join(root, 'perfil', '.git', 'HEAD'))
    await file(join(root, 'perfil', 'Projetos', 'velho', 'a.txt'), { daysAgo: 400 })
    const sys = testSys({ userProfile: join(root, 'perfil') })
    await expect(assertSearchable(join(root, 'perfil', 'Projetos'), sys)).resolves.toBeUndefined()
    expect(await labels(join(root, 'perfil', 'Projetos'), sys)).toEqual(['velho'])
  })
})

describe('isInSkippedArea: áreas em que as buscas não entram', () => {
  const ana = testSys({ windows: 'C:\\Windows', programFiles: ['C:\\Program Files'], userProfile: 'C:\\Users\\ana', noTouch: ['D:\\Programa'] })

  it('recusa AppData, steamapps, Saved Games, programas e o Windows', () => {
    for (const p of [
      'C:\\Users\\ana\\AppData\\Roaming',
      'C:\\Users\\ana\\AppData\\LocalLow\\Jogo',
      'D:\\SteamLibrary\\steamapps\\common',
      'C:\\Users\\ana\\Saved Games',
      'D:\\Programa\\dados',
      'C:\\Program Files\\App',
      'C:\\Windows\\Temp'
    ]) expect(isInSkippedArea(p, ana), p).toBe(true)
  })

  it('aceita pastas comuns', () => {
    for (const p of ['D:\\Projetos', 'C:\\Users\\ana\\Videos', 'D:\\Programas Velhos']) expect(isInSkippedArea(p, ana), p).toBe(false)
  })

  it('assertSearchable recusa essas áreas com skipped-area', async () => {
    await expect(assertSearchable('C:\\Users\\ana\\AppData\\Roaming', ana)).rejects.toThrow('skipped-area')
  })
})

describe('scanStale: nomes que o Windows corta', () => {
  it('não sugere "Projeto " (com espaço no fim) nem a pasta que a contém', async () => {
    const fs = await import('node:fs/promises')
    const long = (p: string) => (process.platform === 'win32' ? '\\\\?\\' + p : p)
    await file(join(root, 'Projeto', 'importante.txt'), { daysAgo: 400 })
    await file(join(root, 'Caixa', 'a.txt'), { daysAgo: 400 })
    await fs.mkdir(long(join(root, 'Caixa', 'velho ')))
    await fs.writeFile(long(join(root, 'Caixa', 'velho ', 'b.txt')), 'x')
    const old = new Date(Date.now() - 400 * 86_400_000)
    await fs.utimes(long(join(root, 'Caixa', 'velho ', 'b.txt')), old, old)
    await fs.utimes(long(join(root, 'Caixa', 'velho ')), old, old)
    await fs.utimes(join(root, 'Caixa'), old, old)
    await fs.mkdir(long(join(root, 'Projeto ')))
    await fs.writeFile(long(join(root, 'Projeto ', 'lixo.txt')), 'y')
    await fs.utimes(long(join(root, 'Projeto ', 'lixo.txt')), old, old)
    await fs.utimes(long(join(root, 'Projeto ')), old, old)
    expect(await labels()).toEqual(['Projeto'])
  })
})
