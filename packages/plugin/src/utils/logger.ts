/**
 * 插件日志工具
 * @description stdout 纯度契约的唯一维护点：
 *              `log: 'json'` 模式下 stdout 只允许出现 JSON 载荷（preview.ts 的 logRoutesJson），
 *              诊断输出（log / debug / logWithTime）仅在 tree 模式打印，
 *              false 与 json 模式下直接丢弃；
 *              warn / logError 走 stderr，任何模式都不影响 stdout。
 *              模式由 createPlugin 在 configResolved 通过 setLoggerOptions 注入。
 */

export type LogMode = false | 'tree' | 'json'

export interface LoggerOptions {
  mode?: LogMode
}

const DEFAULT_OPTIONS: LoggerOptions = {
  mode: false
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
  if (options.mode !== 'tree') return
  console.log(`[onoxm-auto-router] ${message}`)
}

export function warn(message: string, error?: unknown): void {
  console.warn(formatMessage('WARN', message, error))
}

export function logError(message: string, error?: unknown): void {
  console.error(formatMessage('ERROR', message, error))
}

export function debug(message: string): void {
  if (options.mode !== 'tree') return
  console.debug(`[onoxm-auto-router] DEBUG: ${message}`)
}

export function logWithTime(message: string, startTime: number): void {
  if (options.mode !== 'tree') return
  const duration = Date.now() - startTime
  console.log(`[onoxm-auto-router] ${message} (${duration}ms)`)
}
