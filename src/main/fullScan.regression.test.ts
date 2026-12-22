// Casos achados nas revisões de código (os números são das issues no GitHub).
// Cada teste monta um "disco de mentira" numa pasta temporária.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { FoundCache } from './scanner'
import { fullScan, type FullScanDeps } from './fullScan'
import { file, folder, removeRoot, tempRoot, testSys } from './testFs'

let root: string
beforeEach(async () => {
  root = await tempRoot('sweepwise-reg-')
})
afterEach(() => removeRoot(root))

function scan(over: Partial<FullScanDeps> = {}, roots = [root]) {
  return fullScan(
    { roots, months: 6, minBytes: 1000 },
    {
      sys: testSys({ windows: join(root, 'Windows'), userProfile: join(root, 'perfil') }),
      caches: [],
      downloadsDir: null,
      signal: new AbortController().signal,
      onProgress: () => {},
      thresholds: { cache: 100, leftover: 1000, download: 1000 },
      ...over
    }
  )
}

const leftovers = async (over: Partial<FullScanDeps> = {}) => (await scan(over)).filter((i) => i.kind === 'leftover').map((i) => i.path)

describe('varredura completa: o que não pode ser sugerido', () => {
  it('não sugere uma pasta que contém steamapps em uso (#1)', async () => {
    await file(join(root, 'Jogos', 'antigo', 'a.bin'), { bytes: 3000, daysAgo: 400 })
    await file(join(root, 'Jogos', 'SteamLibrary', 'steamapps', 'save.dat'), { bytes: 2000 })
    const paths = (await scan()).map((i) => i.path)
    expect(paths).not.toContain(join(root, 'Jogos'))
    // A subpasta que foi lida inteira e está parada continua aparecendo.
    expect(paths).toContain(join(root, 'Jogos', 'antigo'))
  })

  it('não marca como resto um node_modules sem package.json ao lado (#1)', async () => {
    await file(join(root, 'plugin', 'plugin.xml'), { daysAgo: 400 })
    await file(join(root, 'plugin', 'node_modules', 'lib', 'a.js'), { bytes: 3000, daysAgo: 400 })
    expect(await leftovers()).toEqual([])
  })

  it('não entra na pasta de um programa instalado, nem sugere a pasta de cima (#14)', async () => {
    await file(join(root, 'Epic', 'JogoX', 'jogo.pak'), { bytes: 3000, daysAgo: 400 })
    const paths = (await scan({ sys: testSys({ noTouch: [join(root, 'Epic', 'JogoX')] }) })).map((i) => i.path)
    expect(paths).not.toContain(join(root, 'Epic'))
    expect(paths).not.toContain(join(root, 'Epic', 'JogoX'))
  })

  it('não sugere uma pasta montada ontem com arquivos antigos (#25)', async () => {
    await file(join(root, 'Fotos', 'Arquivo', 'Viagem', 'a.jpg'), { bytes: 3000, daysAgo: 900 })
    await folder(join(root, 'Fotos', 'Arquivo'), { daysAgo: 1 })
    const paths = (await scan()).map((i) => i.path)
    expect(paths).not.toContain(join(root, 'Fotos', 'Arquivo'))
    expect(paths).not.toContain(join(root, 'Fotos'))
  })
})

describe('varredura completa: restos de projeto', () => {
  it('não sugere node_modules de subpasta parada se o projeto está em uso (#5)', async () => {
    await file(join(root, 'loja', '.git', 'HEAD'))
    await file(join(root, 'loja', 'backend', 'server.js'))
    await file(join(root, 'loja', 'frontend', 'package.json'), { daysAgo: 400 })
    await file(join(root, 'loja', 'frontend', 'node_modules', 'lib', 'a.js'), { bytes: 3000, daysAgo: 400 })
    expect(await leftovers()).toEqual([])
  })

  it('sugere o node_modules quando o projeto inteiro está parado, e guarda a raiz para conferir', async () => {
    await file(join(root, 'loja', '.git', 'HEAD'), { daysAgo: 400 })
    await file(join(root, 'loja', 'frontend', 'package.json'), { daysAgo: 400 })
    await file(join(root, 'loja', 'frontend', 'node_modules', 'lib', 'a.js'), { bytes: 3000, daysAgo: 400 })
    const [leftover] = (await scan()).filter((i) => i.kind === 'leftover')
    expect(leftover.path).toBe(join(root, 'loja', 'frontend', 'node_modules'))
    expect(leftover.guard?.root).toBe(join(root, 'loja'))
  })

  it('submódulo parado dentro de um projeto em uso: decide o projeto de fora (#23)', async () => {
    await file(join(root, 'loja', '.git', 'HEAD'))
    await file(join(root, 'loja', 'backend', 'server.js'))
    await file(join(root, 'loja', 'frontend', '.git'), { daysAgo: 400 }) // arquivo de submódulo
    await file(join(root, 'loja', 'frontend', 'package.json'), { daysAgo: 400 })
    await file(join(root, 'loja', 'frontend', 'node_modules', 'lib', 'a.js'), { bytes: 3000, daysAgo: 400 })
    expect(await leftovers()).toEqual([])
  })

  it('monorepo sem .git (package.json com "workspaces"): decide a raiz (#23)', async () => {
    await file(join(root, 'loja', 'package.json'))
    await writeFile(join(root, 'loja', 'package.json'), '{"workspaces":["frontend","backend"]}')
    await file(join(root, 'loja', 'backend', 'server.js'))
    await file(join(root, 'loja', 'frontend', 'package.json'), { daysAgo: 400 })
    await file(join(root, 'loja', 'frontend', 'node_modules', 'lib', 'a.js'), { bytes: 3000, daysAgo: 400 })
    expect(await leftovers()).toEqual([])
  })

  it('não sugere restos de um projeto com uma parte pulada (ex.: a pasta windows do Flutter) (#24)', async () => {
    await file(join(root, 'proj', '.git', 'HEAD'), { daysAgo: 400 })
    await file(join(root, 'proj', 'package.json'), { daysAgo: 400 })
    await file(join(root, 'proj', 'node_modules', 'lib', 'a.js'), { bytes: 3000, daysAgo: 400 })
    await file(join(root, 'proj', 'windows', 'runner', 'main.cpp'))
    expect(await leftovers()).toEqual([])
  })

  it('um .git no perfil do usuário não transforma o perfil inteiro num projeto (#26)', async () => {
    await file(join(root, 'perfil', '.git', 'HEAD'))
    await file(join(root, 'perfil', 'Projetos', 'velho', 'a.bin'), { bytes: 3000, daysAgo: 400 })
    const paths = (await scan()).map((i) => i.path)
    expect(paths).toContain(join(root, 'perfil', 'Projetos'))
  })
})

describe('varredura completa: só os discos marcados (#6)', () => {
  it('deixa de fora caches e Downloads de outro disco', async () => {
    const outro = await tempRoot('sweepwise-outro-')
    try {
      await file(join(outro, 'cache', 'c.bin'), { bytes: 500 })
      await file(join(outro, 'Downloads', 'setup.exe'), { bytes: 3000, daysAgo: 400 })
      const caches: FoundCache[] = [{ label: 'Cache', path: join(outro, 'cache'), safety: 'safe', whatIs: '', ifDeleted: '' }]
      const items = await scan({ caches, downloadsDir: join(outro, 'Downloads') }, [root])
      expect(items).toEqual([])

      const comOutro = await scan({ caches, downloadsDir: join(outro, 'Downloads') }, [root, outro])
      const kinds = comOutro.map((i) => i.kind)
      expect(kinds).toContain('cache')
      expect(kinds).toContain('download')
    } finally {
      await removeRoot(outro)
    }
  })
})

describe('varredura completa: projetos são avaliados inteiros', () => {
  it('nunca sugere o .git nem um pedaço de um projeto, só o projeto todo', async () => {
    await file(join(root, 'Jogo', '.git', 'objects', 'pack.bin'), { bytes: 3000, daysAgo: 400 })
    await file(join(root, 'Jogo', 'Assets', 'Arte', 'a.png'), { bytes: 3000, daysAgo: 400 })
    await file(join(root, 'Jogo', '.vscode', 'settings.json'), { daysAgo: 400 })
    const paths = (await scan()).map((i) => i.path)
    expect(paths).toContain(join(root, 'Jogo'))
    expect(paths).not.toContain(join(root, 'Jogo', '.git'))
    expect(paths).not.toContain(join(root, 'Jogo', 'Assets', 'Arte'))
  })

  it('projeto em uso: nenhuma parte dele é sugerida', async () => {
    await file(join(root, 'Jogo', '.git', 'objects', 'pack.bin'), { bytes: 3000, daysAgo: 400 })
    await file(join(root, 'Jogo', 'Assets', 'Arte', 'a.png'), { bytes: 3000, daysAgo: 400 })
    await file(join(root, 'Jogo', 'src', 'main.cs'))
    expect(await scan()).toEqual([])
  })

  it('não trata extensões do VS Code como restos de projeto', async () => {
    await file(join(root, 'perfil2', '.vscode', 'extensions', 'ext', 'package.json'), { daysAgo: 400 })
    await file(join(root, 'perfil2', '.vscode', 'extensions', 'ext', 'node_modules', 'a.js'), { bytes: 3000, daysAgo: 400 })
    expect(await leftovers()).toEqual([])
  })
})
