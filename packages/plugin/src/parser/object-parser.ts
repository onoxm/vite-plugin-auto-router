// ============================================================
// 源码捕获：把函数 / 复杂表达式序列化
// ============================================================
import { code } from '../utils/code-fragment'
import { minifyFunctionSource } from '../codegen/minify-function'
import {
  skipSpaces,
  readStringLiteral,
  readTemplateLiteral,
  readNumberLiteral,
  readIdentifier,
  findMatchingBracket,
  readAnyExpression
} from './tokenizer'

/** 函数源码包装为 CodeFragment 对象
 *  压缩逻辑统一在 helpers.ts minifyFunctionSource 中处理
 */
export function wrapSource(src: string) {
  return code(src.trim())
}

export function wrapFunctionSource(src: string) {
  return code(minifyFunctionSource(src))
}

/**
 * 从 pos 位置开始捕获一个完整的函数表达式源码
 * 支持：
 *   function(...) {...}
 *   async function(...) {...}
 *   (...) => {...}
 *   (...) => (...)
 *   x => (...)
 *   x => {...}
 */
export function captureFunctionSource(
  src: string,
  pos: number
): { source: string; end: number } | null {
  const originalPos = pos
  // 可选 async 前缀
  pos = skipSpaces(src, pos)
  const ident = readIdentifier(src, pos)
  if (ident && ident.name === 'async') {
    pos = ident.end
    pos = skipSpaces(src, pos)
  }

  // case 1: 以 function 开头
  pos = skipSpaces(src, pos)
  const firstIdent = readIdentifier(src, pos)
  if (firstIdent && firstIdent.name === 'function') {
    const start = originalPos
    pos = firstIdent.end
    pos = skipSpaces(src, pos)
    // 可选：函数名
    const fnName = readIdentifier(src, pos)
    if (fnName) pos = fnName.end
    pos = skipSpaces(src, pos)
    if (src[pos] !== '(') return null
    const parenEnd = findMatchingBracket(src, pos, '(', ')')
    if (parenEnd < 0) return null
    pos = parenEnd + 1
    pos = skipSpaces(src, pos)
    if (src[pos] === '{') {
      const braceEnd = findMatchingBracket(src, pos, '{', '}')
      if (braceEnd < 0) return null
      return { source: src.slice(start, braceEnd + 1), end: braceEnd + 1 }
    }
    return null
  }

  // case 2: 箭头函数 - 可能以 ( 开头，也可能是单个参数
  // 先尝试: (params) => body
  if (src[pos] === '(') {
    const parenEnd = findMatchingBracket(src, pos, '(', ')')
    if (parenEnd < 0) return null
    pos = parenEnd + 1
    pos = skipSpaces(src, pos)
    if (src[pos] === '=' && src[pos + 1] === '>') {
      pos += 2
      pos = skipSpaces(src, pos)
      // body: 可能是块体、也可能是表达式（含嵌套对象字面量）
      // 首先区分：=> await / => async / => yield / => new 等"表达式关键字"
      // 这种情况下后面的 { 表示对象字面量或嵌套调用，不是当前函数的 block body
      const afterArrowIdent = readIdentifier(src, pos)
      const isExpressionKeyword =
        afterArrowIdent !== null &&
        (afterArrowIdent.name === 'await' ||
          afterArrowIdent.name === 'async' ||
          afterArrowIdent.name === 'yield' ||
          afterArrowIdent.name === 'new' ||
          afterArrowIdent.name === 'typeof' ||
          afterArrowIdent.name === 'void' ||
          afterArrowIdent.name === 'delete')
      if (isExpressionKeyword) {
        // 表达式形式：让 readAnyExpression 读到合适终止位置
        const exprEnd = readAnyExpression(src, pos)
        if (exprEnd > pos) {
          return {
            source: src.slice(originalPos, exprEnd).trim(),
            end: exprEnd
          }
        }
      }
      // body: {...} 块体（仅当紧跟 { 时才当做 block body）
      if (src[pos] === '{') {
        const braceEnd = findMatchingBracket(src, pos, '{', '}')
        if (braceEnd < 0) return null
        return {
          source: src.slice(originalPos, braceEnd + 1),
          end: braceEnd + 1
        }
      }
      // 如果不是块体，表达式可能是对象字面量 ({...}) 或其他
      // 我们需要读到这个表达式结束（下一个逗号或结束位置）
      if (src[pos] === '(') {
        const innerEnd = findMatchingBracket(src, pos, '(', ')')
        if (innerEnd >= 0) {
          return {
            source: src.slice(originalPos, innerEnd + 1),
            end: innerEnd + 1
          }
        }
      }
      // 其他表达式：读到下一个 , 或 } 或结束
      while (
        pos < src.length &&
        src[pos] !== ',' &&
        src[pos] !== '}' &&
        src[pos] !== ';'
      )
        pos++
      return { source: src.slice(originalPos, pos).trim(), end: pos }
    }
    return null
  }

  // case 3: 箭头函数 - 单参数形式：param => body
  const singleParam = readIdentifier(src, pos)
  if (singleParam) {
    pos = skipSpaces(src, singleParam.end)
    if (src[pos] === '=' && src[pos + 1] === '>') {
      pos += 2
      pos = skipSpaces(src, pos)
      // 与 case 2 相同的表达式关键字检测
      const afterArrowIdent = readIdentifier(src, pos)
      const isExpressionKeyword =
        afterArrowIdent !== null &&
        (afterArrowIdent.name === 'await' ||
          afterArrowIdent.name === 'async' ||
          afterArrowIdent.name === 'yield' ||
          afterArrowIdent.name === 'new' ||
          afterArrowIdent.name === 'typeof' ||
          afterArrowIdent.name === 'void' ||
          afterArrowIdent.name === 'delete')
      if (isExpressionKeyword) {
        const exprEnd = readAnyExpression(src, pos)
        if (exprEnd > pos) {
          return {
            source: src.slice(originalPos, exprEnd).trim(),
            end: exprEnd
          }
        }
      }
      if (src[pos] === '{') {
        const braceEnd = findMatchingBracket(src, pos, '{', '}')
        if (braceEnd < 0) return null
        return {
          source: src.slice(originalPos, braceEnd + 1),
          end: braceEnd + 1
        }
      }
      if (src[pos] === '(') {
        const innerEnd = findMatchingBracket(src, pos, '(', ')')
        if (innerEnd >= 0) {
          return {
            source: src.slice(originalPos, innerEnd + 1),
            end: innerEnd + 1
          }
        }
      }
      while (
        pos < src.length &&
        src[pos] !== ',' &&
        src[pos] !== '}' &&
        src[pos] !== ';'
      )
        pos++
      return { source: src.slice(originalPos, pos).trim(), end: pos }
    }
  }

  return null
}

// ============================================================
// 对象 / 数组解析（递归下降）
// ============================================================

export function parseObjectLiteral(
  src: string,
  pos: number
): { value: Record<string, unknown>; end: number } | null {
  if (src[pos] !== '{') return null
  const result: Record<string, unknown> = {}
  pos = skipSpaces(src, pos + 1)
  while (pos < src.length) {
    if (src[pos] === '}') {
      pos++
      return { value: result, end: pos }
    }
    // 读取 key
    pos = skipSpaces(src, pos)
    if (src[pos] === '}') {
      pos++
      return { value: result, end: pos }
    }
    let key: string | null = null
    // key 可能是：字符串字面量 / 数字字面量 / 标识符
    if (src[pos] === '"' || src[pos] === "'") {
      const s = readStringLiteral(src, pos)
      if (!s) return null
      key = s.value
      pos = s.end
    } else {
      const maybeNumStart = pos
      const num = readNumberLiteral(src, pos)
      if (num && src[maybeNumStart] !== '+' && src[maybeNumStart] !== '-') {
        key = String(num.value)
        pos = num.end
      } else {
        const id = readIdentifier(src, pos)
        if (id) {
          key = id.name
          pos = id.end
        }
      }
    }
    if (key === null) return null
    // :
    pos = skipSpaces(src, pos)
    if (src[pos] !== ':') return null
    pos++
    pos = skipSpaces(src, pos)
    // 读取 value
    const val = parseAnyValue(src, pos)
    if (!val) return null
    result[key] = val.value
    pos = val.end
    // , 或 }
    pos = skipSpaces(src, pos)
    if (src[pos] === ',') {
      pos++
      continue
    }
    if (src[pos] === '}') {
      pos++
      return { value: result, end: pos }
    }
    return null
  }
  return null
}

export function parseArrayLiteral(
  src: string,
  pos: number
): { value: unknown[]; end: number } | null {
  if (src[pos] !== '[') return null
  const result: unknown[] = []
  pos = skipSpaces(src, pos + 1)
  while (pos < src.length) {
    if (src[pos] === ']') {
      pos++
      return { value: result, end: pos }
    }
    pos = skipSpaces(src, pos)
    if (src[pos] === ']') {
      pos++
      return { value: result, end: pos }
    }
    // 空槽位（连续逗号）
    if (src[pos] === ',') {
      result.push(undefined)
      pos++
      continue
    }
    const val = parseAnyValue(src, pos)
    if (!val) return null
    result.push(val.value)
    pos = val.end
    pos = skipSpaces(src, pos)
    if (src[pos] === ',') {
      pos++
      continue
    }
    if (src[pos] === ']') {
      pos++
      return { value: result, end: pos }
    }
    return null
  }
  return null
}

/**
 * 通用 value 解析：字符串 / 数字 / 布尔 / null / 对象 / 数组 / 函数 / 模板 / 标识符
 */
export function parseAnyValue(
  src: string,
  pos: number
): { value: unknown; end: number } | null {
  pos = skipSpaces(src, pos)
  if (pos >= src.length) return null
  const ch = src[pos]

  // 对象
  if (ch === '{') return parseObjectLiteral(src, pos)
  // 数组
  if (ch === '[') return parseArrayLiteral(src, pos)
  // 字符串
  if (ch === '"' || ch === "'") {
    const s = readStringLiteral(src, pos)
    if (s) return { value: s.value, end: s.end }
    return null
  }
  // 模板字符串
  if (ch === '`') {
    const t = readTemplateLiteral(src, pos)
    if (t) return { value: wrapSource(t.source), end: t.end }
    return null
  }
  // 数字 / 负数
  if (
    (ch >= '0' && ch <= '9') ||
    ((ch === '-' || ch === '+') &&
      pos + 1 < src.length &&
      src[pos + 1] >= '0' &&
      src[pos + 1] <= '9')
  ) {
    const n = readNumberLiteral(src, pos)
    if (n) return { value: n.value, end: n.end }
    return null
  }
  // 函数 / 关键字
  const ident = readIdentifier(src, pos)
  if (ident) {
    // true / false / null
    if (ident.name === 'true') return { value: true, end: ident.end }
    if (ident.name === 'false') return { value: false, end: ident.end }
    if (ident.name === 'null') return { value: null, end: ident.end }
    if (ident.name === 'undefined') return { value: undefined, end: ident.end }
    // function(...) {...}  /  async function(...) {...}
    if (ident.name === 'function' || ident.name === 'async') {
      const cap = captureFunctionSource(src, pos)
      if (cap) return { value: wrapFunctionSource(cap.source), end: cap.end }
    }
    // 标识符后面跟 => 是箭头函数（如 params => ...）
    pos = skipSpaces(src, ident.end)
    if (src[pos] === '=' && src[pos + 1] === '>') {
      const cap = captureFunctionSource(src, pos - ident.name.length)
      if (cap) return { value: wrapFunctionSource(cap.source), end: cap.end }
    }
    // 标识符后面跟 (  → 可能是函数调用：如 defineConfig({...})
    if (src[pos] === '(') {
      // 捕获到匹配的 )
      const parenEnd = findMatchingBracket(src, pos, '(', ')')
      if (parenEnd >= 0) {
        return {
          value: wrapSource(src.slice(pos - ident.name.length, parenEnd + 1)),
          end: parenEnd + 1
        }
      }
    }
    // 成员表达式：config.title
    if (src[pos] === '.') {
      const start = pos - ident.name.length
      pos = pos + 1
      while (pos < src.length) {
        const id = readIdentifier(src, pos)
        if (!id) break
        pos = id.end
        if (src[pos] === '.') {
          pos++
          continue
        }
        break
      }
      return { value: wrapSource(src.slice(start, pos)), end: pos }
    }
    // 普通标识符（变量）
    return { value: wrapSource(ident.name), end: ident.end }
  }
  // 直接以 ( 开头 → 箭头函数
  if (ch === '(') {
    const cap = captureFunctionSource(src, pos)
    if (cap) return { value: wrapFunctionSource(cap.source), end: cap.end }
  }
  return null
}
