// A conferência antes de limpar, numa pasta temporária de verdade.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ScanItem } from '../shared/types'
import { isLeftoverDir, measureFolder, scanCaches, staleItem } from './scanner'
import { unchangedSinceScan, type GuardRules } from './changeGuard'
import { file, folder, removeRoot, tempRoot, testSys } from './testFs'

let root: string
beforeEach(async () => {
  root = await tempRoot('sweepwise-guard-')
})
afterEach(() => removeRoot(root))

const rules = (over: Partial<GuardRules> = {}): GuardRules => ({ sys: testSys(), cachePaths: new Set(), ...over })

/** Como a busca faz: mede, monta o item e guarda o caminho real (session.ts). */
async function scanned(dir: string): Promise<ScanItem> {
  const item = staleItem(dir, await measureFolder(dir, { undated: isLeftoverDir }), Date.now())
  return { ...item, guard: { ...item.guard!, real: await realpath(dir) } }
}

describe('unchangedSinceScan', () => {
  it('libera uma pasta que continua igual', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    expect(await unchangedSinceScan(item, rules())).toBe(true)
  })

  it('recusa se apareceu um arquivo novo depois da varredura', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    await writeFile(join(root, 'velho', 'novo.txt'), 'importante')
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa se um arquivo antigo foi movido para dentro depois da varredura (#17)', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    await file(join(root, 'outra', 'contrato.pdf'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    await rename(join(root, 'outra', 'contrato.pdf'), join(root, 'velho', 'contrato.pdf'))
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa se uma pasta de cima virou junção para outro lugar (#18)', async () => {
    await file(join(root, 'isca', 'Fotos', 'a.jpg'), { daysAgo: 400 })
    await file(join(root, 'Nuvem', 'Fotos', 'b.jpg'), { daysAgo: 400 })
    const item = await scanned(join(root, 'isca', 'Fotos'))
    await rename(join(root, 'isca'), join(root, 'isca-antiga'))
    await symlink(join(root, 'Nuvem'), join(root, 'isca'), 'junction')
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa se o lugar real agora é protegido', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    expect(await unchangedSinceScan(item, rules({ sys: testSys({ noTouch: [join(root, 'velho')] }) }))).toBe(false)
  })

  it('recusa se apareceu dentro algo em que a busca não entra', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    await mkdir(join(root, 'velho', 'steamapps'))
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa se a pasta não existe mais', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    await rm(join(root, 'velho'), { recursive: true })
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('node_modules: recusa se o projeto voltou a ser usado', async () => {
    await file(join(root, 'p', 'package.json'), { daysAgo: 400 })
    await file(join(root, 'p', 'node_modules', 'lib', 'a.js'), { daysAgo: 400 })
    const project = await measureFolder(join(root, 'p'), { undated: isLeftoverDir })
    const nm = await measureFolder(join(root, 'p', 'node_modules'))
    const path = join(root, 'p', 'node_modules')
    const item: ScanItem = {
      ...staleItem(path, nm, Date.now()),
      kind: 'leftover',
      guard: { root: join(root, 'p'), newest: project.newestMtime, skipLeftovers: true, real: await realpath(path) }
    }
    expect(await unchangedSinceScan(item, rules())).toBe(true)
    await writeFile(join(root, 'p', 'index.js'), 'novo')
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa um item sem o caminho real guardado na busca (#47)', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    expect(await unchangedSinceScan({ ...item, guard: { ...item.guard!, real: undefined } }, rules())).toBe(false)
    expect(await unchangedSinceScan({ ...item, guard: undefined }, rules())).toBe(false)
  })
})

describe('unchangedSinceScan: o conteúdo tem de ser o mesmo da busca', () => {
  it('recusa se entrou um arquivo com as datas antigas preservadas (robocopy, backup)', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    // Arquivo de 900 dias atrás, e a pasta volta à data de antes: só a contagem denuncia.
    await file(join(root, 'velho', 'contrato.pdf'), { bytes: 5000, daysAgo: 900 })
    await folder(join(root, 'velho'), { daysAgo: 400 })
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa um download que mudou de tamanho mantendo a data', async () => {
    await file(join(root, 'setup.exe'), { bytes: 5000, daysAgo: 400 })
    const path = join(root, 'setup.exe')
    const item: ScanItem = { ...staleItem(path, { sizeBytes: 5000, fileCount: 1, newestMtime: Date.now() - 400 * 86_400_000, hasExe: true }, Date.now()), kind: 'download' }
    item.guard = { root: path, newest: item.lastModified, skipLeftovers: false, real: await realpath(path) }
    expect(await unchangedSinceScan(item, rules())).toBe(true)
    await file(path, { bytes: 9000, daysAgo: 400 })
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })
})

describe('unchangedSinceScan: caches', () => {
  async function cacheItem(path: string): Promise<ScanItem> {
    const [item] = await scanCaches([{ label: 'C', path, safety: 'safe', whatIs: '', ifDeleted: '' }])
    return { ...item, guard: { ...item.guard!, real: await realpath(path) } }
  }

  it('libera o cache que mudou por dentro (cache muda sozinho)', async () => {
    await file(join(root, 'cache', 'a.bin'), { bytes: 500 })
    const item = await cacheItem(join(root, 'cache'))
    await writeFile(join(root, 'cache', 'novo.bin'), 'x')
    expect(await unchangedSinceScan(item, rules())).toBe(true)
  })

  it('recusa o cache que virou junção para outra pasta depois da busca', async () => {
    await file(join(root, 'cache', 'a.bin'), { bytes: 500 })
    await file(join(root, 'Fotos', 'ferias.jpg'), { bytes: 500, daysAgo: 400 })
    const item = await cacheItem(join(root, 'cache'))
    await rename(join(root, 'cache'), join(root, 'cache-velho'))
    await symlink(join(root, 'Fotos'), join(root, 'cache'), 'junction')
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('libera o cache que já era junção na busca (cache movido para outro disco)', async () => {
    await file(join(root, 'D', 'npm-cache', 'a.bin'), { bytes: 500 })
    await symlink(join(root, 'D', 'npm-cache'), join(root, 'npm-cache'), 'junction')
    const item = await cacheItem(join(root, 'npm-cache'))
    expect(await unchangedSinceScan(item, rules())).toBe(true)
  })

  it('cache que já não existe: nada a fazer', async () => {
    await file(join(root, 'cache', 'a.bin'), { bytes: 500 })
    const item = await cacheItem(join(root, 'cache'))
    await rm(join(root, 'cache'), { recursive: true })
    expect(await unchangedSinceScan(item, rules())).toBe(true)
  })
})
