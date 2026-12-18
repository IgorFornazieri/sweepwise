// Pastas de programas instalados, lidas do registro do Windows (a mesma
// lista de "Adicionar ou remover programas"). A varredura não entra nelas
// e nada dentro delas é limpo: um jogo pode ser usado todo dia sem que os
// arquivos dele mudem.
import { execFile } from 'node:child_process'

const UNINSTALL_KEYS = [
  'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
]

// Sai em UTF-8 para não estragar nomes com acento ("Área de Trabalho").
const SCRIPT =
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; ' +
  `Get-ItemProperty ${UNINSTALL_KEYS.map((k) => `'${k}'`).join(',')} -ErrorAction SilentlyContinue | ` +
  'ForEach-Object { $_.InstallLocation } | Where-Object { $_ }'

/** Transforma a saída do PowerShell em caminhos limpos, sem repetir e sem raízes de disco. */
export function parseInstallLocations(output: string): string[] {
  const seen = new Set<string>()
  const dirs: string[] = []
  for (const line of output.split(/\r?\n/)) {
    const path = line
      .trim()
      .replace(/^"+|"+$/g, '')
      .replace(/[\\/]+$/, '')
    if (!/^[a-z]:\\./i.test(path)) continue // só caminhos completos e que não são a raiz
    const key = path.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    dirs.push(path)
  }
  return dirs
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
      (err, stdout) => resolve(err ? [] : parseInstallLocations(String(stdout)))
    )
  })
  return cached
}
