// Códigos de erro que atravessam do processo principal para a tela.
// Pelo IPC só chega o texto do erro ("Error invoking remote method ...: Error:
// sweepwise:cancelled"). Por isso o código vai no fim da mensagem, com um
// prefixo que nenhum caminho do Windows tem (":" não é permitido em nomes).

export const ERROR_CODES = [
  'cancelled',
  'inside-project',
  'skipped-area',
  'not-picked',
  'invalid-months',
  'invalid-options',
  'apps-unavailable',
  'busy'
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

const PREFIX = 'sweepwise:'

export function appError(code: ErrorCode): Error {
  return new Error(PREFIX + code)
}

/** O código de um erro do app, ou null se for outro erro (de disco, por exemplo). */
export function errorCode(err: unknown): ErrorCode | null {
  const text = String(err instanceof Error ? err.message : err).trim()
  const code = /sweepwise:([a-z-]+)$/.exec(text)?.[1] ?? ''
  return (ERROR_CODES as readonly string[]).includes(code) ? (code as ErrorCode) : null
}
