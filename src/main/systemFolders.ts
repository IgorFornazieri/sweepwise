// Monta a lista do que é protegido neste PC (SystemFolders). Recebe tudo
// "de fora" (variáveis de ambiente, pastas do Electron, programas do registro)
// para poder ser testada sem Electron (systemFolders.test.ts).
import { isInsidePath, normalizePath, type SystemFolders } from '../shared/rules'

export type UserFolderName = 'home' | 'documents' | 'desktop' | 'downloads' | 'pictures' | 'videos' | 'music' | 'appData'
const USER_FOLDERS: UserFolderName[] = ['home', 'documents', 'desktop', 'downloads', 'pictures', 'videos', 'music', 'appData']

export interface SystemInputs {
  env: Record<string, string | undefined>
  /** app.getPath do Electron (segue as pastas movidas para outro disco ou para o OneDrive). */
  getPath: (name: UserFolderName) => string | null
  /** Pastas dos programas instalados (installedApps.ts). */
  appDirs: string[]
  /** Caminho real (sem junções). Se falhar, o caminho fica como está. */
  realpath: (path: string) => Promise<string>
}

const present = (p: string | null | undefined): p is string => typeof p === 'string' && p !== ''

/** Junta cada caminho com o caminho real dele (sem junções), sem repetir. */
async function withRealPaths(paths: string[], realpath: SystemInputs['realpath']): Promise<string[]> {
  const all = new Map<string, string>()
  for (const p of paths) {
    all.set(normalizePath(p), p)
    const real = await realpath(p).catch(() => p)
    all.set(normalizePath(real), real)
  }
  return [...all.values()]
}

export async function buildSystemFolders(input: SystemInputs): Promise<SystemFolders> {
  const { env } = input
  const userProfile = env.USERPROFILE ?? input.getPath('home') ?? ''
  const userFolders = [...USER_FOLDERS.map(input.getPath), env.LOCALAPPDATA].filter(present)
  const oneDrive = [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial].filter(present)
  // Um "programa instalado" no próprio perfil ou numa pasta pessoal travaria
  // tudo; esses registros são ignorados.
  const apps = input.appDirs.filter((dir) => ![userProfile, ...userFolders].filter(present).some((keep) => isInsidePath(keep, dir)))
  const windows = env.WINDIR ?? 'C:\\Windows'
  const programFiles = [env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramData].filter(present)
  return {
    windows,
    programFiles: await withRealPaths(programFiles, input.realpath),
    userProfile,
    userFolders: await withRealPaths(userFolders, input.realpath),
    // O OneDrive pode ter sido movido com uma junção: a busca pode chegar à
    // pasta real pelo outro nome. Guarda as duas formas (o Windows real também).
    noTouch: await withRealPaths([...oneDrive, ...apps, windows], input.realpath)
  }
}
