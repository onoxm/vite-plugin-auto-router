export interface LoggerOptions {
  verbose?: boolean
  silent?: boolean
}

const DEFAULT_OPTIONS: LoggerOptions = {
  verbose: false,
  silent: false
}

let options = { ...DEFAULT_OPTIONS }

export function setLoggerOptions(opts: LoggerOptions): void {
  options = { ...DEFAULT_OPTIONS, ...opts }
}

function formatMessage(
  prefix: string,
  message: string,
  error?: unknown
): string {
  let result = `[ono-auto-router] ${prefix}: ${message}`
  if (error) {
    if (error instanceof Error) {
      result += `\n  Error: ${error.message}`
      if (error.stack) {
        result += `\n  Stack: ${error.stack}`
      }
    } else {
      result += `\n  ${String(error)}`
    }
  }
  return result
}

export function log(message: string): void {
  if (options.silent) return
  console.log(`[ono-auto-router] ${message}`)
}

export function warn(message: string, error?: unknown): void {
  if (options.silent) return
  console.warn(formatMessage('WARN', message, error))
}

export function logError(message: string, error?: unknown): void {
  if (options.silent) return
  console.error(formatMessage('ERROR', message, error))
}

export function debug(message: string): void {
  if (!options.verbose || options.silent) return
  console.debug(`[ono-auto-router] DEBUG: ${message}`)
}

export function logWithTime(message: string, startTime: number): void {
  if (options.silent) return
  const duration = Date.now() - startTime
  console.log(`[ono-auto-router] ${message} (${duration}ms)`)
}

export function catchAndLog<T>(fn: () => T, message: string): T | null {
  try {
    return fn()
  } catch (e) {
    logError(message, e)
    return null
  }
}

export async function catchAndLogAsync<T>(
  fn: () => Promise<T>,
  message: string
): Promise<T | null> {
  try {
    return await fn()
  } catch (e) {
    logError(message, e)
    return null
  }
}
