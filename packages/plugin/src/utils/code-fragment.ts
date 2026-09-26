/**
 * 代码片段模块
 * @description 提供一种在 JSON 序列化过程中保留"原样代码输出"的机制。
 *              替代之前使用的 "<start>...</end>" 字符串标记方案。
 *
 * 数据流程：
 *   1. parser/object-parser.ts 解析 config → 遇到函数/组件，用 code() 包装为 CodeFragment
 *   2. helpers.ts formatFunction → 识别 CodeFragment，存入 cachedFunctions
 *   3. templates.ts stringifyWithCode → 遍历路由配置，CodeFragment 的 source 直接输出
 *   4. generator.ts formatTemplate → 替换占位 key 为 CodeFragment，最终输出无转义
 */

import { isValidIdentifier } from './identifier-char'

export interface CodeFragment {
  __code: true
  source: string
}

export function isCodeFragment(v: unknown): v is CodeFragment {
  return (
    typeof v === 'object' &&
    v !== null &&
    (v as { __code?: unknown }).__code === true
  )
}

export function code(source: string): CodeFragment {
  return { __code: true, source }
}

/**
 * 自定义序列化器：
 *   - CodeFragment 对象直接输出 source（不做 JSON 转义）
 *   - 其他值按标准 JSON 规则输出
 *   - 支持缩进格式化，输出格式与 JSON.stringify(value, null, indent) 一致
 */
export function stringifyWithCode(value: unknown, indent: number = 2): string {
  const pad = ' '.repeat(indent)
  let level = 0

  const write = (val: unknown): string => {
    if (isCodeFragment(val)) {
      return val.source
    }
    if (val === null) return 'null'
    if (typeof val === 'string') return JSON.stringify(val)
    if (typeof val === 'number' || typeof val === 'boolean') return String(val)

    if (Array.isArray(val)) {
      if (val.length === 0) return '[]'
      level++
      const inner = val.map(item => pad.repeat(level) + write(item)).join(',\n')
      level--
      return `[\n${inner}\n${pad.repeat(level)}]`
    }

    if (typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>)
      if (entries.length === 0) return '{}'
      level++
      const inner = entries
        .map(([k, v]) => {
          const keyStr = isValidIdentifier(k) ? k : JSON.stringify(k)
          return `${pad.repeat(level)}${keyStr}: ${write(v)}`
        })
        .join(',\n')
      level--
      return `{\n${inner}\n${pad.repeat(level)}}`
    }

    return 'undefined'
  }

  return write(value)
}
