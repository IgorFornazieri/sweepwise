// Onde as buscas não entram. Usado pela varredura completa e por Pastas paradas,
// para as duas seguirem a mesma regra.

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

export function shouldSkip(name: string, parentName: string): boolean {
  const n = name.toLowerCase()
  if (n === 'extensions' && EDITOR_DIRS.has(parentName.toLowerCase())) return true
  return SKIP_NAMES.has(n) || n.startsWith('$') || n.startsWith('onedrive')
}

