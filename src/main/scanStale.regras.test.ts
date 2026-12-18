// Pastas paradas segue as mesmas regras da varredura completa.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { isInsideProject, isInSkippedArea, scanStale } from './scanner'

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
    expect(await isInsideProject(join(root, 'Projeto'))).toBe(true)
    expect(await isInsideProject(join(root, 'Projeto', 'Assets'))).toBe(true)
  })
})

describe('assertSearchable: áreas em que as buscas não entram', () => {
  const ana = { windows: 'C:\\Windows', programFiles: ['C:\\Program Files'], userProfile: 'C:\\Users\\ana', noTouch: ['D:\\Programa'] }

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
})

describe('scanStale: programas portáteis', () => {
  it('avisa quando a pasta parada tem programas (.exe) dentro', async () => {
    await file(join(root, 'Portatil', 'app.exe'), 400)
    await file(join(root, 'Fotos', 'a.jpg'), 400)
    const items = await scanStale(root, 6, sys)
    expect(items.find((i) => i.label === 'Portatil')?.whatIs).toContain('programas (.exe)')
    expect(items.find((i) => i.label === 'Fotos')?.whatIs).not.toContain('.exe')
  })
})
