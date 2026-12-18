// Pastas de programas instalados, lidas do registro do Windows (a mesma
// lista de "Adicionar ou remover programas"). A varredura não entra nelas
// e nada dentro delas é limpo: um jogo pode ser usado todo dia sem que os
// arquivos dele mudem.
//
// Muitos programas não preenchem InstallLocation (neste PC de teste, 124 de
// 229). Para esses, a pasta vem do desinstalador (UninstallString) e do
// ícone (DisplayIcon), que quase sempre ficam dentro da pasta do programa.
import { execFile } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { win32 } from 'node:path'

const UNINSTALL_KEYS = [
  'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
]

// Uma linha por valor: "L<tab>pasta", "U<tab>desinstalador", "I<tab>ícone".
// Sai em UTF-8 para não estragar nomes com acento ("Área de Trabalho").
const SCRIPT =
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; ' +
  `Get-ItemProperty ${UNINSTALL_KEYS.map((k) => `'${k}'`).join(',')} -ErrorAction SilentlyContinue | ` +
  'ForEach-Object { ' +
  'if ($_.InstallLocation) { "L`t" + $_.InstallLocation }; ' +
  'if ($_.UninstallString) { "U`t" + $_.UninstallString }; ' +
  'if ($_.DisplayIcon) { "I`t" + $_.DisplayIcon } }'

/** Padroniza um caminho do registro: "/" vira "\", tira "." e "..", aspas e a barra do fim. */
function cleanPath(raw: string): string | null {
  const unquoted = raw.trim().replace(/^"+|"+$/g, '').replace(/\//g, '\\')
  if (!/^[a-z]:\\./i.test(unquoted)) return null // só caminhos completos e que não são a raiz
  const path = win32.normalize(unquoted).replace(/\\+$/, '')
  return /^[a-z]:\\./i.test(path) ? path : null
}

/**
 * Tira o arquivo de um comando do registro e devolve a pasta dele:
 * '"D:\App\uninst.exe" /S' -> 'D:\App'; 'D:\App\app.exe,0' -> 'D:\App'.
 * "MsiExec.exe /X{...}" (sem caminho) devolve null.
 */
function folderOfCommand(value: string): string | null {
  const v = value.trim()
  const file = v.startsWith('"') ? v.slice(1, v.indexOf('"', 1) > 0 ? v.indexOf('"', 1) : undefined) : v.match(/^[a-z]:[\\/].*?\.(exe|ico|dll)/i)?.[0]
  if (!file) return null
  const path = cleanPath(file.replace(/,-?\d+$/, ''))
  return path ? cleanPath(win32.dirname(path)) : null
}

/** Transforma a saída do PowerShell em pastas, sem repetir e sem raízes de disco. */
export function parseUninstallOutput(output: string): string[] {
  const seen = new Set<string>()
  const dirs: string[] = []
  for (const line of output.split(/\r?\n/)) {
    const tab = line.indexOf('\t')
    const kind = tab > 0 ? line.slice(0, tab) : 'L'
    const value = tab > 0 ? line.slice(tab + 1) : line
    const dir = kind === 'L' ? cleanPath(value) : folderOfCommand(value)
    if (!dir) continue
    const key = dir.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    dirs.push(dir)
  }
  return dirs
}

/** Troca nomes curtos do Windows (D:\JOGOS~1) pelo nome completo, quando a pasta existe. */
function longName(path: string): string {
  try {
    return realpathSync.native(path)
  } catch {
    return path
  }
}

let cached: Promise<string[]> | null = null

/** Lê uma vez por execução do app; se falhar, segue sem a lista. */
export function installedAppDirs(): Promise<string[]> {
  if (process.platform !== 'win32') return Promise.resolve([])
  cached ??= new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', SCRIPT],
      { timeout: 20_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => resolve(err ? [] : [...new Set(parseUninstallOutput(String(stdout)).map(longName))])
    )
  })
  return cached
}
