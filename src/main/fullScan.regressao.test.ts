// Casos achados na revisão de código (issues #1, #5, #6 e #14).
// Cada teste monta um "disco de mentira" numa pasta temporária.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { FoundCache } from './scanner'
import { fullScan, type FullScanDeps } from './fullScan'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sweepwise-reg-'))
})
afterEach(() => rm(root, { recursive: true, force: true }))

async function file(path: string, bytes: number, daysAgo: number) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, Buffer.alloc(bytes))
  const t = new Date(Date.now() - daysAgo * 86_400_000)
  await utimes(path, t, t)
}

function scan(over: Partial<FullScanDeps> = {}, roots = [root]) {
  return fullScan(
    { roots, months: 6, minBytes: 1000 },
    {
      sys: { windows: join(root, 'Windows'), programFiles: [], userProfile: join(root, 'perfil') },
      caches: [],
      downloadsDir: null,
      signal: new AbortController().signal,
      onProgress: () => {},
      thresholds: { cache: 100, leftover: 1000, download: 1000 },
      ...over
    }
  )
}

describe('varredura completa: o que não pode ser sugerido', () => {
  it('não sugere uma pasta que contém steamapps em uso (#1)', async () => {
    await file(join(root, 'Jogos', 'antigo', 'a.bin'), 3000, 400)
    await file(join(root, 'Jogos', 'SteamLibrary', 'steamapps', 'save.dat'), 2000, 0)
    const paths = (await scan()).map((i) => i.path)
    expect(paths).not.toContain(join(root, 'Jogos'))
    // A subpasta que foi lida inteira e está parada continua aparecendo.
    expect(paths).toContain(join(root, 'Jogos', 'antigo'))
  })

  it('não marca como resto um node_modules sem package.json ao lado (#1)', async () => {
    await file(join(root, 'plugin', 'plugin.xml'), 10, 400)
    await file(join(root, 'plugin', 'node_modules', 'lib', 'a.js'), 3000, 400)
    expect((await scan()).filter((i) => i.kind === 'leftover')).toEqual([])
  })

  it('não sugere node_modules de subpasta parada se o projeto está em uso (#5)', async () => {
    await file(join(root, 'loja', '.git', 'HEAD'), 10, 0)
    await file(join(root, 'loja', 'backend', 'server.js'), 10, 0)
    await file(join(root, 'loja', 'frontend', 'package.json'), 10, 400)
    await file(join(root, 'loja', 'frontend', 'node_modules', 'lib', 'a.js'), 3000, 400)
    expect((await scan()).filter((i) => i.kind === 'leftover')).toEqual([])
  })

  it('sugere o node_modules quando o projeto inteiro está parado, e guarda a raiz para conferir', async () => {
    await file(join(root, 'loja', '.git', 'HEAD'), 10, 400)
    await file(join(root, 'loja', 'frontend', 'package.json'), 10, 400)
    await file(join(root, 'loja', 'frontend', 'node_modules', 'lib', 'a.js'), 3000, 400)
    const [leftover] = (await scan()).filter((i) => i.kind === 'leftover')
    expect(leftover.path).toBe(join(root, 'loja', 'frontend', 'node_modules'))
    expect(leftover.guard?.root).toBe(join(root, 'loja'))
  })

  it('não entra na pasta de um programa instalado, nem sugere a pasta de cima (#14)', async () => {
    await file(join(root, 'Epic', 'JogoX', 'jogo.pak'), 3000, 400)
    const paths = (await scan({ sys: { windows: 'X:\\nada', programFiles: [], userProfile: 'X:\\perfil', noTouch: [join(root, 'Epic', 'JogoX')] } })).map((i) => i.path)
    expect(paths).not.toContain(join(root, 'Epic'))
    expect(paths).not.toContain(join(root, 'Epic', 'JogoX'))
  })
})

describe('varredura completa: só os discos marcados (#6)', () => {
  it('deixa de fora caches e Downloads de outro disco', async () => {
    const outro = await mkdtemp(join(tmpdir(), 'sweepwise-outro-'))
    try {
      await file(join(outro, 'cache', 'c.bin'), 500, 0)
      await file(join(outro, 'Downloads', 'setup.exe'), 3000, 400)
      const caches: FoundCache[] = [{ label: 'Cache', path: join(outro, 'cache'), safety: 'safe', whatIs: '', ifDeleted: '' }]
      const items = await scan({ caches, downloadsDir: join(outro, 'Downloads') }, [root])
      expect(items).toEqual([])

      const comOutro = await scan({ caches, downloadsDir: join(outro, 'Downloads') }, [root, outro])
      const kinds = comOutro.map((i) => i.kind)
      expect(kinds).toContain('cache')
      expect(kinds).toContain('download')
    } finally {
      await rm(outro, { recursive: true, force: true })
    }
  })
})

describe('varredura completa: projetos são avaliados inteiros', () => {
  it('nunca sugere o .git nem um pedaço de um projeto, só o projeto todo', async () => {
    await file(join(root, 'Jogo', '.git', 'objects', 'pack.bin'), 3000, 400)
    await file(join(root, 'Jogo', 'Assets', 'Arte', 'a.png'), 3000, 400)
    await file(join(root, 'Jogo', '.vscode', 'settings.json'), 10, 400)
    const paths = (await scan()).map((i) => i.path)
    expect(paths).toContain(join(root, 'Jogo'))
    expect(paths).not.toContain(join(root, 'Jogo', '.git'))
    expect(paths).not.toContain(join(root, 'Jogo', 'Assets', 'Arte'))
  })

  it('projeto em uso: nenhuma parte dele é sugerida', async () => {
    await file(join(root, 'Jogo', '.git', 'objects', 'pack.bin'), 3000, 400)
    await file(join(root, 'Jogo', 'Assets', 'Arte', 'a.png'), 3000, 400)
    await file(join(root, 'Jogo', 'src', 'main.cs'), 10, 0)
    expect(await scan()).toEqual([])
  })

  it('não trata extensões do VS Code como restos de projeto', async () => {
    await file(join(root, 'perfil2', '.vscode', 'extensions', 'ext', 'package.json'), 10, 400)
    await file(join(root, 'perfil2', '.vscode', 'extensions', 'ext', 'node_modules', 'a.js'), 3000, 400)
    expect((await scan()).filter((i) => i.kind === 'leftover')).toEqual([])
  })
})
