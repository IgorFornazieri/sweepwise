// Testa a varredura de verdade, numa pasta temporária criada só para o teste.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { measureFolder, scanStale } from './scanner'

const DAY = 86_400_000
const NOW = Date.now()
let root: string

async function file(path: string, bytes: number, daysAgo: number) {
  await writeFile(path, Buffer.alloc(bytes))
  const t = new Date(NOW - daysAgo * DAY)
  await utimes(path, t, t)
}

async function dir(path: string, daysAgo: number) {
  const t = new Date(NOW - daysAgo * DAY)
  await utimes(path, t, t)
}

// beforeAll roda uma vez antes dos testes: monta a pasta de exemplo.
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'sweepwise-teste-'))
  // projeto-velho: nada mudou há 400 dias
  await mkdir(join(root, 'projeto-velho', 'src'), { recursive: true })
  await file(join(root, 'projeto-velho', 'a.txt'), 300, 400)
  await file(join(root, 'projeto-velho', 'src', 'b.txt'), 200, 400)
  await dir(join(root, 'projeto-velho', 'src'), 400)
  await dir(join(root, 'projeto-velho'), 400)
  // projeto-ativo: um arquivo antigo, mas outro mexido ontem
  await mkdir(join(root, 'projeto-ativo'))
  await file(join(root, 'projeto-ativo', 'velho.txt'), 100, 400)
  await file(join(root, 'projeto-ativo', 'novo.txt'), 100, 1)
})

// afterAll apaga a pasta de exemplo no final.
afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

const sys = { windows: 'C:\\Windows', programFiles: [], userProfile: 'C:\\Users\\ninguem' }

describe('measureFolder', () => {
  it('soma o tamanho e conta os arquivos, inclusive em subpastas', async () => {
    const s = await measureFolder(join(root, 'projeto-velho'))
    expect(s.sizeBytes).toBe(500)
    expect(s.fileCount).toBe(2)
  })
})

describe('scanStale', () => {
  it('acha só a pasta em que nada mudou no período', async () => {
    const items = await scanStale(root, 6, sys, NOW)
    expect(items.map((i) => i.label)).toEqual(['projeto-velho'])
    expect(items[0].sizeBytes).toBe(500)
  })
})
