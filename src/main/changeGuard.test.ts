// A conferência antes de limpar (#4), numa pasta temporária de verdade.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { measureFolder, staleItem } from './scanner'
import { unchangedSinceScan } from './changeGuard'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sweepwise-guard-'))
})
afterEach(() => rm(root, { recursive: true, force: true }))

async function file(path: string, daysAgo: number) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, 'x')
  const t = new Date(Date.now() - daysAgo * 86_400_000)
  await utimes(path, t, t)
}

async function scanned(dir: string) {
  return staleItem(dir, await measureFolder(dir), Date.now())
}

describe('unchangedSinceScan', () => {
  it('libera uma pasta que continua igual', async () => {
    await file(join(root, 'velho', 'a.txt'), 400)
    const item = await scanned(join(root, 'velho'))
    expect(await unchangedSinceScan(item)).toBe(true)
  })

  it('recusa se apareceu um arquivo novo depois da varredura', async () => {
    await file(join(root, 'velho', 'a.txt'), 400)
    const item = await scanned(join(root, 'velho'))
    await writeFile(join(root, 'velho', 'novo.txt'), 'importante')
    expect(await unchangedSinceScan(item)).toBe(false)
  })

  it('recusa se a pasta não existe mais', async () => {
    await file(join(root, 'velho', 'a.txt'), 400)
    const item = await scanned(join(root, 'velho'))
    await rm(join(root, 'velho'), { recursive: true })
    expect(await unchangedSinceScan(item)).toBe(false)
  })

  it('node_modules: recusa se o projeto voltou a ser usado', async () => {
    await file(join(root, 'p', 'package.json'), 400)
    await file(join(root, 'p', 'node_modules', 'lib', 'a.js'), 400)
    const project = await measureFolder(join(root, 'p'))
    const nm = await measureFolder(join(root, 'p', 'node_modules'))
    const item = {
      ...staleItem(join(root, 'p', 'node_modules'), nm, Date.now()),
      kind: 'leftover' as const,
      guard: { root: join(root, 'p'), newest: project.newestMtime, skipLeftovers: true }
    }
    expect(await unchangedSinceScan(item)).toBe(true)
    await writeFile(join(root, 'p', 'index.js'), 'novo')
    expect(await unchangedSinceScan(item)).toBe(false)
  })

  it('item sem conferência (cache) passa direto', async () => {
    const item = { ...(await scanned(root)), kind: 'cache' as const, guard: undefined }
    expect(await unchangedSinceScan(item)).toBe(true)
  })
})
