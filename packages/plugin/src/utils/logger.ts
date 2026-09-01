export interface LoggerOptions {
  verbose?: boolean
}

const DEFAULT_OPTIONS: LoggerOptions = {
  verbose: false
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
  let result = `[onoxm-auto-router] ${prefix}: ${message}`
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
  console.log(`[onoxm-auto-router] ${message}`)
}

export function warn(message: string, error?: unknown): void {
  console.warn(formatMessage('WARN', message, error))
}

export function logError(message: string, error?: unknown): void {
  console.error(formatMessage('ERROR', message, error))
}

export function debug(message: string): void {
  if (!options.verbose) return
  console.debug(`[onoxm-auto-router] DEBUG: ${message}`)
}

export function logWithTime(message: string, startTime: number): void {
  const duration = Date.now() - startTime
  console.log(`[onoxm-auto-router] ${message} (${duration}ms)`)
}
