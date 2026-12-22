// As travas do processo principal, de ponta a ponta: a sessão de verdade
// (a mesma que o ipc.ts usa), com o disco de mentira e uma Lixeira falsa.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readdir, realpath, rename, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import type { SystemFolders } from '../shared/rules'
import { createSession, type SessionDeps } from './session'
import { file, removeRoot, tempRoot, testSys } from './testFs'

let root: string
beforeEach(async () => {
  root = await tempRoot('sweepwise-sessao-')
})
afterEach(() => removeRoot(root))

function setup(over: Partial<SessionDeps> = {}, sys: SystemFolders = testSys()) {
  const trash = vi.fn(async (_path: string) => {})
  const session = createSession({
    systemFolders: async () => sys,
    knownCaches: () => [],
    downloadsDir: () => null,
    realpath: (p) => realpath(p),
    trash,
    listChildren: async () => [],
    sizeOf: async () => 0,
    ...over
  })
  return { session, trash }
}

describe('Pastas paradas pela sessão', () => {
  it('recusa uma pasta que não foi escolhida na janela do Windows', async () => {
    const { session } = setup()
    await expect(session.scanStale(root, 6)).rejects.toThrow('not-picked')
  })

  it('recusa um prazo que a tela não oferece', async () => {
    const { session } = setup()
    const picked = await session.registerPicked(root)
    await expect(session.scanStale(picked, 5)).rejects.toThrow('invalid-months')
  })

  it('escolher uma junção guarda e varre o caminho real (#19)', async () => {
    await file(join(root, 'Nuvem', 'Documentos', 'a.docx'), { daysAgo: 400 })
    await symlink(join(root, 'Nuvem'), join(root, 'atalho'), 'junction')
    const sys = testSys({ noTouch: [join(root, 'Nuvem')] })
    const { session } = setup({}, sys)
    const picked = await session.registerPicked(join(root, 'atalho'))
    expect(picked).toBe(await realpath(join(root, 'Nuvem')))
    await expect(session.scanStale(picked, 6)).rejects.toThrow('skipped-area')
    // O caminho escrito (a junção) não foi o escolhido: também é recusado.
    await expect(session.scanStale(join(root, 'atalho'), 6)).rejects.toThrow('not-picked')
  })

  it('o Cancelar para a busca de verdade', async () => {
    for (let i = 0; i < 30; i++) await file(join(root, `pasta${i}`, 'a.txt'), { daysAgo: 400 })
    const { session } = setup()
    const picked = await session.registerPicked(root)
    const search = session.scanStale(picked, 6)
    session.cancel()
    await expect(search).rejects.toThrow('cancelled')
  })

  it('sem a lista de programas instalados, a busca não roda (#21)', async () => {
    const { session } = setup({ systemFolders: async () => Promise.reject(new Error('PowerShell bloqueado')) })
    const picked = await session.registerPicked(root)
    await expect(session.scanStale(picked, 6)).rejects.toThrow('apps-unavailable')
  })
})

describe('limpeza pela sessão', () => {
  async function scanOld() {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const ctx = setup()
    const picked = await ctx.session.registerPicked(root)
    const [item] = await ctx.session.scanStale(picked, 6)
    return { ...ctx, item }
  }

  it('limpa o que apareceu na busca e recusa um caminho qualquer', async () => {
    const { session, trash, item } = await scanOld()
    const results = await session.clean([item.id, 'C:\\qualquer'])
    expect(trash).toHaveBeenCalledWith(item.path)
    expect(results.find((r) => r.id === item.id)).toMatchObject({ ok: true })
    expect(results.find((r) => r.id === 'C:\\qualquer')).toMatchObject({ ok: false, refused: true })
  })

  it('recusa se uma pasta de cima virou junção depois da busca (#18)', async () => {
    await file(join(root, 'isca', 'Fotos', 'a.jpg'), { daysAgo: 400 })
    await file(join(root, 'Nuvem', 'Fotos', 'b.jpg'), { daysAgo: 400 })
    const { session, trash } = setup()
    const picked = await session.registerPicked(join(root, 'isca'))
    const [item] = await session.scanStale(picked, 6)
    await rename(join(root, 'isca'), join(root, 'isca-antiga'))
    await symlink(join(root, 'Nuvem'), join(root, 'isca'), 'junction')
    const [result] = await session.clean([item.id])
    expect(trash).not.toHaveBeenCalled()
    expect(result).toMatchObject({ refused: true })
  })

  it('não limpa enquanto uma busca está rodando', async () => {
    const { session, item } = await scanOld()
    for (let i = 0; i < 30; i++) await file(join(root, `p${i}`, 'a.txt'), { daysAgo: 400 })
    const search = session.scanStale(await session.registerPicked(root), 6)
    await expect(session.clean([item.id])).rejects.toThrow('busy')
    session.cancel()
    await search.catch(() => {})
  })

  it('o que foi limpo sai da lista: pedir de novo é recusado', async () => {
    const { session, item } = await scanOld()
    await session.clean([item.id])
    const [again] = await session.clean([item.id])
    expect(again).toMatchObject({ refused: true })
  })
})

describe('limpeza de caches pela sessão', () => {
  it('cache que virou junção para as Fotos depois da busca: nada vai para a Lixeira', async () => {
    await file(join(root, 'cache', 'c.bin'), { bytes: 500 })
    await file(join(root, 'Fotos', 'ferias.jpg'), { bytes: 500, daysAgo: 400 })
    const { session, trash } = setup({
      knownCaches: () => [{ label: 'Cache', path: join(root, 'cache'), safety: 'safe', whatIs: '', ifDeleted: '' }],
      listChildren: async (d) => (await readdir(d)).map((n) => join(d, n))
    })
    const [item] = await session.scanCaches()
    await rename(join(root, 'cache'), join(root, 'cache-velho'))
    await symlink(join(root, 'Fotos'), join(root, 'cache'), 'junction')
    const [result] = await session.clean([item.id])
    expect(trash).not.toHaveBeenCalled()
    expect(result).toMatchObject({ ok: false, refused: true })
  })

  it('cache normal: esvazia por dentro', async () => {
    await file(join(root, 'cache', 'c.bin'), { bytes: 500 })
    const { session, trash } = setup({
      knownCaches: () => [{ label: 'Cache', path: join(root, 'cache'), safety: 'safe', whatIs: '', ifDeleted: '' }],
      listChildren: async (d) => (await readdir(d)).map((n) => join(d, n))
    })
    const [item] = await session.scanCaches()
    const [result] = await session.clean([item.id])
    expect(trash).toHaveBeenCalledWith(join(root, 'cache', 'c.bin'))
    expect(result.ok).toBe(true)
  })
})
