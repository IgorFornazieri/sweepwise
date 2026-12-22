// Pastas de programas instalados, lidas do registro do Windows (a mesma
// lista de "Adicionar ou remover programas"). A varredura não entra nelas e
// nada dentro delas vai para a Lixeira, exceto os caches do catálogo, que são
// esvaziados por dentro (ver cleanPlan.ts). Um jogo pode ser usado todo dia
// sem que os arquivos dele mudem.
//
// Muitos programas não preenchem InstallLocation. Para esses, a pasta vem do
// desinstalador (UninstallString) e do ícone (DisplayIcon). É uma
// aproximação: eles costumam ficar na pasta do programa ou numa subpasta
// (bin, x64...), e nesse caso a pasta protegida sobe até a de cima. Quando
// ficam fora da pasta do programa, ela não é descoberta por aqui; por isso
// uma pasta parada com .exe dentro também vem com um aviso.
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

/** Subpastas típicas onde ficam o .exe e o desinstalador: a pasta do programa é a de cima. */
const BINARY_DIRS = new Set(['bin', 'bin32', 'bin64', 'x64', 'x86', 'win32', 'win64', 'binaries', 'uninstall', 'uninst', '_uninst'])

/** Padroniza um caminho do registro: "/" vira "\", tira "." e "..", aspas e a barra do fim. */
function cleanPath(raw: string): string | null {
  const unquoted = raw.trim().replace(/^"+|"+$/g, '').replace(/\//g, '\\')
  if (!/^[a-z]:\\./i.test(unquoted)) return null // só caminhos completos e que não são a raiz
  const path = win32.normalize(unquoted).replace(/\\+$/, '')
  return /^[a-z]:\\./i.test(path) ? path : null
}

/** '"D:\App\uninst.exe" /S' -> 'D:\App\uninst.exe' */
function quotedPath(value: string): string | null {
  const end = value.indexOf('"', 1)
  return end > 1 ? value.slice(1, end) : null
}

/** 'D:\App\app.exe,0' ou 'D:\App\uninst.exe /S' -> o caminho até o .exe/.ico/.dll */
function barePath(value: string): string | null {
  return /^[a-z]:[\\/].*?\.(exe|ico|dll)/i.exec(value)?.[0] ?? null
}

/**
 * A pasta de um comando do registro. "MsiExec.exe /X{...}" (sem caminho)
 * devolve null. Sobe enquanto a pasta for uma subpasta típica (bin, x64...).
 */
function folderOfCommand(value: string): string | null {
  const v = value.trim()
  const file = v.startsWith('"') ? quotedPath(v) : barePath(v)
  const path = file ? cleanPath(file.replace(/,-?\d+$/, '')) : null
  let dir = path ? cleanPath(win32.dirname(path)) : null
  while (dir && BINARY_DIRS.has(win32.basename(dir).toLowerCase())) dir = cleanPath(win32.dirname(dir))
  return dir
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

/** Pelo caminho completo, não pelo PATH (que pode apontar para outro powershell.exe). */
function powershellPath(): string {
  const systemRoot = process.env.SystemRoot ?? process.env.WINDIR ?? 'C:\\Windows'
  return win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
}

let cached: Promise<string[]> | null = null

/**
 * Lê uma vez por execução do app. Se falhar (PowerShell bloqueado, demora
 * demais), REJEITA e não guarda a falha: sem a lista, as buscas não rodam
 * (ver ipc.ts), e a próxima tentativa lê de novo.
 */
export function installedAppDirs(): Promise<string[]> {
  if (process.platform !== 'win32') return Promise.resolve([])
  cached ??= new Promise<string[]>((resolve, reject) => {
    execFile(
      powershellPath(),
      ['-NoProfile', '-NonInteractive', '-Command', SCRIPT],
      { timeout: 30_000, windowsHide: true, maxBuffer: 32 * 1024 * 1024 },
      (err, stdout) => {
        if (err) reject(err)
        else resolve([...new Set(parseUninstallOutput(String(stdout)).map(longName))])
      }
    )
  }).catch((err: unknown) => {
    cached = null
    throw err
  })
  return cached
}
