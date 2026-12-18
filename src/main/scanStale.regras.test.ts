// Pastas paradas segue as mesmas regras da varredura completa.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { scanStale } from './scanner'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sweepwise-paradas-'))
})
afterEach(() => rm(root, { recursive: true, force: true }))

async function file(path: string, daysAgo: number) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, 'conteúdo')
  const t = new Date(Date.now() - daysAgo * 86_400_000)
  await utimes(path, t, t)
}

const sys = { windows: 'X:\\Windows', programFiles: [], userProfile: 'X:\\Users\\ninguem' }
const labels = async (folder = root, extra = {}) => (await scanStale(folder, 6, { ...sys, ...extra })).map((i) => i.label)

describe('scanStale: mesmas regras da varredura completa', () => {
  it('não sugere uma pasta que contém steamapps', async () => {
    await file(join(root, 'Jogos', 'velho.txt'), 400)
    await file(join(root, 'Jogos', 'SteamLibrary', 'steamapps', 'save.dat'), 400)
    await file(join(root, 'Fotos', 'a.jpg'), 400)
    expect(await labels()).toEqual(['Fotos'])
  })

  it('não sugere uma pasta que contém um programa instalado', async () => {
    await file(join(root, 'Epic', 'JogoX', 'jogo.pak'), 400)
    await file(join(root, 'Epic', 'leia.txt'), 400)
    expect(await labels(root, { noTouch: [join(root, 'Epic', 'JogoX')] })).toEqual([])
  })

  it('sugere um projeto inteiro, mas recusa olhar dentro de um projeto', async () => {
    await file(join(root, 'Projeto', '.git', 'HEAD'), 400)
    await file(join(root, 'Projeto', 'Assets', 'a.png'), 400)
    expect(await labels()).toEqual(['Projeto'])
    await expect(scanStale(join(root, 'Projeto'), 6, sys)).rejects.toThrow('inside-project')
    await expect(scanStale(join(root, 'Projeto', 'Assets'), 6, sys)).rejects.toThrow('inside-project')
  })
})
