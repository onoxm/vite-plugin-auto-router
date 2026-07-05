// ============================================================
// 底层：字符级扫描工具
// ============================================================

import {
  skipBlockComment,
  skipLineComment,
  skipStringLiteral as skipStrLiteral
} from '../utils/string-scanner'

export {
  findMatchingBracket,
  skipSpacesAndComments as skipSpaces
} from '../utils/string-scanner'

/**
 * 读取字符串字面量（支持单引号 / 双引号）
 * 返回解析后的字符串值 + 结束位置（闭合引号后）
 */
export function readStringLiteral(
  src: string,
  pos: number
): { value: string; end: number } | null {
  const delim = src[pos]
  if (delim !== '"' && delim !== "'") return null
  pos++
  let value = ''
  while (pos < src.length) {
    const ch = src[pos]
    if (ch === delim) {
      pos++
      return { value, end: pos }
    }
    if (ch === '\\') {
      pos++
      if (pos >= src.length) return null
      const esc = src[pos]
      const map: Record<string, string> = {
        n: '\n',
        r: '\r',
        t: '\t',
        '\\': '\\',
        '"': '"',
        "'": "'",
        '`': '`',
        '0': '\0'
      }
      if (map[esc] !== undefined) {
        value += map[esc]
        pos++
      } else {
        value += esc
        pos++
      }
      continue
    }
    value += ch
    pos++
  }
  return null
}

/**
 * 读取模板字符串字面量（从 ` 开始到匹配的 ` 结束）
 * 返回原始源码片段 + 结束位置（因为含有 ${...} 插值，不静态求值）
 */
export function readTemplateLiteral(
  src: string,
  pos: number
): { source: string; end: number } | null {
  if (src[pos] !== '`') return null
  const start = pos
  const end = skipStrLiteral(src, pos)
  if (end <= start) return null
  return { source: src.slice(start, end), end }
}

/**
 * 统一的字符串跳过函数，跳过字符串字面量（单引号、双引号、反引号）
 * 返回跳过之后的位置，如果不是字符串则返回原位置
 */
export function skipString(src: string, pos: number): number {
  const ch = src[pos]
  if (ch === '"' || ch === "'") {
    const str = readStringLiteral(src, pos)
    return str ? str.end : pos
  }
  if (ch === '`') {
    const tpl = readTemplateLiteral(src, pos)
    return tpl ? tpl.end : pos
  }
  return pos
}

/**
 * 读取数字字面量
 */
export function readNumberLiteral(
  src: string,
  pos: number
): { value: number; end: number } | null {
  const start = pos
  // 可选负号
  if (src[pos] === '-' || src[pos] === '+') pos++
  while (pos < src.length) {
    const ch = src[pos]
    if (
      (ch >= '0' && ch <= '9') ||
      ch === '.' ||
      ch === 'e' ||
      ch === 'E' ||
      ch === '_' ||
      (ch >= 'a' && ch <= 'f') ||
      (ch >= 'A' && ch <= 'F') ||
      ch === 'x' ||
      ch === 'X' ||
      ch === 'b' ||
      ch === 'B' ||
      ch === 'o' ||
      ch === 'O'
    ) {
      pos++
      continue
    }
    break
  }
  if (pos === start) return null
  if (pos === start + 1 && (src[start] === '-' || src[start] === '+'))
    return null
  const raw = src.slice(start, pos).replace(/_/g, '')
  const value = Number(raw)
  if (Number.isNaN(value)) return null
  return { value, end: pos }
}

/**
 * 读取标识符（变量名、关键字等）
 */
export function readIdentifier(
  src: string,
  pos: number
): { name: string; end: number } | null {
  const start = pos
  if (pos < src.length) {
    const ch = src[pos]
    if (
      !(
        ch === '_' ||
        ch === '$' ||
        (ch >= 'a' && ch <= 'z') ||
        (ch >= 'A' && ch <= 'Z')
      )
    ) {
      return null
    }
    pos++
  }
  while (pos < src.length) {
    const ch = src[pos]
    if (
      ch === '_' ||
      ch === '$' ||
      (ch >= '0' && ch <= '9') ||
      (ch >= 'a' && ch <= 'z') ||
      (ch >= 'A' && ch <= 'Z')
    ) {
      pos++
      continue
    }
    break
  }
  if (pos === start) return null
  return { name: src.slice(start, pos), end: pos }
}

/**
 * 从 pos 位置读取一个"顶层表达式"到其自然结尾
 * 用于 () => await { ... } 或类似场景，正确处理嵌套对象、数组、括号
 * 终止条件：遇到顶级的逗号 / 分号 / 右花括号（}） 或字符串末尾
 */
export function readAnyExpression(src: string, pos: number): number {
  let i = pos
  let depth = 0
  let hasOpened = false
  while (i < src.length) {
    const ch = src[i]
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipStrLiteral(src, i)
      continue
    }
    if (ch === '/' && src[i + 1] === '/') {
      i = skipLineComment(src, i)
      continue
    }
    if (ch === '/' && src[i + 1] === '*') {
      i = skipBlockComment(src, i)
      continue
    }
    if (ch === '(' || ch === '{' || ch === '[') {
      depth++
      hasOpened = true
      i++
      continue
    }
    if (ch === ')' || ch === '}' || ch === ']') {
      if (depth > 0) {
        depth--
        i++
        if (hasOpened && depth === 0) return i
        continue
      }
      if (ch === '}') return i
      return i
    }
    if (depth === 0) {
      if (ch === ',' || ch === ';') return i
    }
    i++
  }
  return i
}
