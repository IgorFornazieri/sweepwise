// Só para os testes: monta "discos de mentira" numa pasta temporária, com
// arquivos e pastas de datas antigas.
//
// A data de uma pasta conta como uso: ela muda quando algo é criado, sai ou
// é renomeado DIRETAMENTE nela. Ao criar um arquivo, o sistema muda a data da
// pasta dele (e de cada pasta nova, a da pasta de cima) para "agora"; file()
// e folder() acertam essas pastas para a data que o teste pediu, como se o
// conteúdo tivesse sido criado naquela época. Cada pasta fica com a data do
// conteúdo mais novo criado nela.
import { mkdir, mkdtemp, rm, rmdir, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, parse, sep } from 'node:path'
import type { SystemFolders } from '../shared/rules'

export const DAY = 86_400_000

const roots = new Set<string>()
/** Data "de mentira" de cada pasta criada pelos testes. */
const folderTimes = new Map<string, number>()

/**
 * Onde criar as pastas dos testes. No Windows a pasta temporária fica dentro
 * do AppData, onde Pastas paradas se recusa a procurar; aí usamos uma pasta na
 * raiz do disco do projeto (fora do projeto, que tem .git).
 */
async function testBase(): Promise<string> {
  const tmp = tmpdir()
  if (!/[\\/]appdata[\\/]/i.test(tmp)) return tmp
  const base = join(parse(process.cwd()).root, 'sweepwise-test-tmp')
  await mkdir(base, { recursive: true })
  return base
}

/** Cria a pasta raiz de um teste (apague com removeRoot). */
export async function tempRoot(prefix: string): Promise<string> {
  // Os arquivos de teste rodam em paralelo: outro pode apagar a pasta base
  // vazia (removeRoot) entre criá-la e criar a nossa. Aí é só tentar de novo.
  for (let attempt = 0; ; attempt++) {
    try {
      const root = await mkdtemp(join(await testBase(), prefix))
      roots.add(root)
      return root
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT' || attempt >= 20) throw err
    }
  }
}

export async function removeRoot(root: string): Promise<void> {
  roots.delete(root)
  await rm(root, { recursive: true, force: true })
  // A pasta da raiz do disco só fica enquanto houver teste usando.
  if (dirname(root).endsWith('sweepwise-test-tmp')) await rmdir(dirname(root)).catch(() => {})
}

const at = (daysAgo: number, now = Date.now()) => now - daysAgo * DAY
const inTestRoot = (dir: string) => [...roots].some((r) => dir === r || dir.startsWith(r + sep))

/** Cria `dir` e as pastas que faltam; devolve as que foram criadas agora. */
async function makeDirs(dir: string): Promise<string[]> {
  const created: string[] = []
  for (let d = dir; !(await stat(d).then(() => true, () => false)); d = dirname(d)) created.push(d)
  await mkdir(dir, { recursive: true })
  return created
}

/** Põe nas pastas que o sistema acabou de mudar a data que o teste quer. */
async function settle(dirs: string[], time: number): Promise<void> {
  for (const d of new Set(dirs)) {
    if (!inTestRoot(d)) continue
    const t = Math.max(folderTimes.get(d) ?? time, time)
    folderTimes.set(d, t)
    await utimes(d, new Date(t), new Date(t))
  }
}

export interface FileOptions {
  bytes?: number
  daysAgo?: number
  now?: number
}

/** Cria um arquivo com a data de `daysAgo` dias atrás (e as pastas que faltarem). */
export async function file(path: string, { bytes = 10, daysAgo = 0, now }: FileOptions = {}): Promise<void> {
  const t = at(daysAgo, now)
  const created = await makeDirs(dirname(path))
  await writeFile(path, Buffer.alloc(bytes))
  await utimes(path, new Date(t), new Date(t))
  await settle([dirname(path), ...created, ...created.map(dirname)], t)
}

/** Cria uma pasta (vazia, se nova) e põe nela a data de `daysAgo` dias atrás. */
export async function folder(path: string, { daysAgo = 0, now }: Omit<FileOptions, 'bytes'> = {}): Promise<void> {
  const t = at(daysAgo, now)
  const created = await makeDirs(path)
  folderTimes.set(path, t)
  await settle([path, ...created, ...created.map(dirname)], t)
}

/** Um SystemFolders de mentira: nada do PC de verdade é protegido nos testes. */
export function testSys(over: Partial<SystemFolders> = {}): SystemFolders {
  return { windows: 'X:\\Windows', programFiles: [], userProfile: 'X:\\Users\\ninguem', userFolders: [], noTouch: [], ...over }
}
