// Onde as buscas não entram. É a mesma regra para a varredura completa, para
// Pastas paradas e para a conferência antes de limpar (makeBlocker).
import { isUnsafeName, normalizePath, type SystemFolders } from '../shared/rules'

/**
 * Pastas em que a varredura nem entra: sistema, programas, jogos gerenciados
 * por lojas e pastas de extensões de editores. A pasta que contém uma delas
 * também não vira sugestão, porque iria junto para a Lixeira.
 */
export const SKIP_NAMES = new Set([
  'windows',
  'program files',
  'program files (x86)',
  'programdata',
  'system volume information',
  'recovery',
  'config.msi',
  'msocache',
  'perflogs',
  'windowsapps',
  'wpsystem',
  'appdata', // os caches de dentro dela já vêm do catálogo
  'saved games', // saves de jogos
  'steamapps', // jogos da Steam: desinstale pela Steam, não apagando a pasta
  'steamlibrary',
  'epic games',
  'riot games',
  'gog games',
  'gog galaxy',
  'xboxgames',
  'ea games',
  'ubisoft game launcher',
  '.p2' // plugins do Eclipse
])

/** Pastas de editores cujas extensões trazem node_modules e package.json próprios. */
const EDITOR_DIRS = new Set(['.vscode', '.vscode-insiders', '.cursor', '.windsurf'])

/** Pula esta pasta só pelo nome? (`parentName` = nome da pasta de cima) */
export function shouldSkip(name: string, parentName: string): boolean {
  const n = name.toLowerCase()
  if (n === 'extensions' && EDITOR_DIRS.has(parentName.toLowerCase())) return true
  return SKIP_NAMES.has(n) || n.startsWith('$') || n.startsWith('onedrive') || isUnsafeName(name)
}

/** Recebe o caminho, o nome e o nome da pasta de cima; true = não entra. */
export type Blocker = (fullPath: string, name: string, parentName: string) => boolean

/**
 * A regra completa de "onde a busca não entra": os nomes acima, os caches do
 * catálogo (são esvaziados por dentro, não apagados) e as pastas protegidas
 * inteiras (OneDrive e programas instalados, com e sem junções).
 */
export function makeBlocker(sys: SystemFolders, cachePaths: Set<string>): Blocker {
  const noTouch = new Set(sys.noTouch.map(normalizePath))
  return (fullPath, name, parentName) => {
    if (shouldSkip(name, parentName)) return true
    const key = normalizePath(fullPath)
    return cachePaths.has(key) || noTouch.has(key)
  }
}
