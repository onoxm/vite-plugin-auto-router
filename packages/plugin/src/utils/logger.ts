/**
 * 插件日志工具
 * @description stdout 纯度契约的唯一维护点：
 *              `log: 'json'` 模式下 stdout 只允许出现 JSON 载荷（preview.ts 的 logRoutesJson），
 *              诊断输出（log / debug / logWithTime）仅在 tree 模式打印，
 *              false 与 json 模式下直接丢弃；
 *              warn / logError 走 stderr，任何模式都不影响 stdout。
 *              模式由 createPlugin 在 configResolved 通过 setLoggerOptions 注入。
 *              插件名前缀与消息版式集中在本模块维护，调用方不应在消息里手写前缀。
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

const PREFIX = '[onoxm-auto-router]'

/**
 * 剥离消息里冗余的手写插件名前缀
 * @description 前缀由本模块统一维护。调用方若自带前缀，会得到
 *              `[onoxm-auto-router] WARN: [onoxm-auto-router] ...` 的双重前缀。
 *              注意这里只剥离**开头**的 PREFIX，不影响消息中作为内容出现的
 *              `virtual:onoxm-auto-router/react` 等字样。
 */
function stripPrefix(message: string): string {
  return message.startsWith(PREFIX)
    ? message.slice(PREFIX.length).trimStart()
    : message
}

/** 拼接插件名前缀（用于 log / debug 这类不带 `LEVEL:` 前缀的直出消息） */
function withPrefix(message: string): string {
  return message.startsWith(PREFIX) ? message : `${PREFIX} ${message}`
}

function formatMessage(
  prefix: string,
  message: string,
  error?: unknown
): string {
  let result = `${PREFIX} ${prefix}: ${stripPrefix(message)}`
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
  console.log(withPrefix(message))
}

/**
 * 无视模式直接输出
 * @description 供**已自行做触发闸门**的消费者使用（如 `preset: log.tree`）：
 *              输出内容需要与 `log` 模式一致（同样的插件名前缀），但触发时机由
 *              调用方按路由元信息变化控制，而不是每次生成都打印。
 */
export function logAlways(message: string): void {
  console.log(withPrefix(message))
}

export function warn(message: string, error?: unknown): void {
  console.warn(formatMessage('WARN', message, error))
}

/**
 * 进度提示
 * @description 写 stderr 但不带 `WARN` / `ERROR` 级别，避免把「一次性迁移成功」
 *              渲染成告警；也不会污染 `log: 'json'` 模式下的 stdout。
 */
export function info(message: string): void {
  process.stderr.write(`${withPrefix(message)}\n`)
}

export function logError(message: string, error?: unknown): void {
  console.error(formatMessage('ERROR', message, error))
}

export function debug(message: string): void {
  if (options.mode !== 'tree') return
  console.debug(withPrefix(`DEBUG: ${message}`))
}

export function logWithTime(message: string, startTime: number): void {
  if (options.mode !== 'tree') return
  const duration = Date.now() - startTime
  console.log(withPrefix(`${message} (${duration}ms)`))
}
