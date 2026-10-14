import { code } from '../utils/code-fragment'
import { minifyFunctionSource } from '../utils/minify-function'
import { skipRegexLiteral } from '../utils/string-scanner'
import {
  findMatchingBracket,
  readAnyExpression,
  readIdentifier,
  readJsxElement,
  readNumberLiteral,
  readStringLiteral,
  readTemplateLiteral,
  skipSpaces,
  skipStringLiteral
} from './tokenizer'

function wrapSource(src: string) {
  return code(src.trim())
}

function wrapFunctionSource(src: string) {
  return code(minifyFunctionSource(src))
}

function parseArrowBody(
  src: string,
  pos: number,
  originalPos: number
): { source: string; end: number } | null {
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
  // JSX implicit return: () => <div>...</div>
  if (src[pos] === '<') {
    const jsx = readJsxElement(src, pos)
    if (jsx) {
      return {
        source: src.slice(originalPos, jsx.end),
        end: jsx.end
      }
    }
  }
  // Fallback: scan for simple expressions (identifiers, numbers, etc.)
  // Skip strings, comments and regex literals to avoid including them in the value
  while (pos < src.length) {
    const ch = src[pos]
    if (ch === '"' || ch === "'" || ch === '`') {
      pos = skipStringLiteral(src, pos)
      continue
    }
    // Stop at comments — they are not part of the value
    if (ch === '/' && src[pos + 1] === '/') break
    if (ch === '/' && src[pos + 1] === '*') break
    // 正则字面量整体跳过：`() => /"/.test(x)` 里的引号不是字符串定界符，
    // 漏掉它会让兜底循环一路扫到对象末尾之外
    if (ch === '/') {
      const afterRegex = skipRegexLiteral(src, pos)
      if (afterRegex > pos) {
        pos = afterRegex
        continue
      }
    }
    if (ch === ',' || ch === '}' || ch === ';') break
    pos++
  }
  return { source: src.slice(originalPos, pos).trim(), end: pos }
}

export function captureFunctionSource(
  src: string,
  pos: number
): { source: string; end: number } | null {
  const originalPos = pos
  pos = skipSpaces(src, pos)
  const ident = readIdentifier(src, pos)
  if (ident && ident.name === 'async') {
    pos = ident.end
    pos = skipSpaces(src, pos)
  }

  pos = skipSpaces(src, pos)
  const firstIdent = readIdentifier(src, pos)
  if (firstIdent && firstIdent.name === 'function') {
    const start = originalPos
    pos = firstIdent.end
    pos = skipSpaces(src, pos)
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

  if (src[pos] === '(') {
    const parenEnd = findMatchingBracket(src, pos, '(', ')')
    if (parenEnd < 0) return null
    pos = parenEnd + 1
    pos = skipSpaces(src, pos)
    if (src[pos] === '=' && src[pos + 1] === '>') {
      pos += 2
      pos = skipSpaces(src, pos)
      return parseArrowBody(src, pos, originalPos)
    }
    return null
  }

  const singleParam = readIdentifier(src, pos)
  if (singleParam) {
    pos = skipSpaces(src, singleParam.end)
    if (src[pos] === '=' && src[pos + 1] === '>') {
      pos += 2
      pos = skipSpaces(src, pos)
      return parseArrowBody(src, pos, originalPos)
    }
  }

  return null
}

// ============================================================================
// 对象 / 数组解析（递归下降）
// ============================================================================

type AddElementFn<T> = (
  result: T,
  key: string | undefined,
  value: unknown
) => void

type ProcessElementResult = {
  key?: string
  value: unknown
  end: number
}

type ProcessElementFn = (
  src: string,
  pos: number
) => ProcessElementResult | null

function parseCollection<T>(
  src: string,
  pos: number,
  open: string,
  close: string,
  createResult: () => T,
  processElement: ProcessElementFn,
  addElement: AddElementFn<T>
): { value: T; end: number } | null {
  if (src[pos] !== open) return null
  const result = createResult()
  pos = skipSpaces(src, pos + 1)

  while (pos < src.length) {
    if (src[pos] === close) {
      pos++
      return { value: result, end: pos }
    }

    pos = skipSpaces(src, pos)
    if (src[pos] === close) {
      pos++
      return { value: result, end: pos }
    }

    const elem = processElement(src, pos)
    if (!elem) return null

    addElement(result, elem.key, elem.value)

    pos = elem.end
    pos = skipSpaces(src, pos)

    if (src[pos] === ',') {
      pos++
      continue
    }

    if (src[pos] === close) {
      pos++
      return { value: result, end: pos }
    }

    return null
  }

  return null
}

export function parseObjectLiteral(
  src: string,
  pos: number
): { value: Record<string, unknown>; end: number } | null {
  const processElement: ProcessElementFn = (src, pos) => {
    let key: string | null = null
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
    pos = skipSpaces(src, pos)
    if (src[pos] !== ':') return null
    pos++
    pos = skipSpaces(src, pos)
    const val = parseAnyValue(src, pos)
    if (!val) return null
    return { key, value: val.value, end: val.end }
  }

  return parseCollection(
    src,
    pos,
    '{',
    '}',
    () => ({}) as Record<string, unknown>,
    processElement,
    (result, key, value) => {
      if (key !== undefined) {
        result[key] = value
      }
    }
  )
}

function parseArrayLiteral(
  src: string,
  pos: number
): { value: unknown[]; end: number } | null {
  const processElement: ProcessElementFn = (src, pos) => {
    if (src[pos] === ',') {
      return { key: undefined, value: undefined, end: pos + 1 }
    }
    const val = parseAnyValue(src, pos)
    if (!val) return null
    return { key: undefined, value: val.value, end: val.end }
  }

  return parseCollection(
    src,
    pos,
    '[',
    ']',
    () => [] as unknown[],
    processElement,
    (result, _key, value) => {
      result.push(value)
    }
  )
}

// ============================================================================
// 值解析辅助函数
// ============================================================================

function parseLiteralValue(
  src: string,
  pos: number
): { value: unknown; end: number } | null {
  if (src[pos] === '"' || src[pos] === "'") {
    const s = readStringLiteral(src, pos)
    if (s) return { value: s.value, end: s.end }
    return null
  }

  if (src[pos] === '`') {
    const t = readTemplateLiteral(src, pos)
    if (t) return { value: wrapSource(t.source), end: t.end }
    return null
  }

  if (
    (src[pos] >= '0' && src[pos] <= '9') ||
    ((src[pos] === '-' || src[pos] === '+') &&
      pos + 1 < src.length &&
      src[pos + 1] >= '0' &&
      src[pos + 1] <= '9')
  ) {
    const n = readNumberLiteral(src, pos)
    if (n) return { value: n.value, end: n.end }
    return null
  }

  return null
}

function parseIdentifierValue(
  src: string,
  pos: number
): { value: unknown; end: number } | null {
  const ident = readIdentifier(src, pos)
  if (!ident) return null

  const identStart = pos

  if (ident.name === 'true') return { value: true, end: ident.end }
  if (ident.name === 'false') return { value: false, end: ident.end }
  if (ident.name === 'null') return { value: null, end: ident.end }
  if (ident.name === 'undefined') return { value: undefined, end: ident.end }

  if (ident.name === 'function' || ident.name === 'async') {
    const cap = captureFunctionSource(src, pos)
    if (cap) return { value: wrapFunctionSource(cap.source), end: cap.end }
  }

  const afterIdent = skipSpaces(src, ident.end)

  if (src[afterIdent] === '=' && src[afterIdent + 1] === '>') {
    const cap = captureFunctionSource(src, identStart)
    if (cap) return { value: wrapFunctionSource(cap.source), end: cap.end }
  }

  if (src[afterIdent] === '(') {
    const parenEnd = findMatchingBracket(src, afterIdent, '(', ')')
    if (parenEnd >= 0) {
      return {
        value: wrapSource(src.slice(identStart, parenEnd + 1)),
        end: parenEnd + 1
      }
    }
  }

  if (src[afterIdent] === '.') {
    let memberPos = afterIdent + 1
    while (memberPos < src.length) {
      const id = readIdentifier(src, memberPos)
      if (!id) break
      memberPos = id.end
      if (src[memberPos] === '.') {
        memberPos++
        continue
      }
      break
    }
    return {
      value: wrapSource(src.slice(identStart, memberPos)),
      end: memberPos
    }
  }

  return { value: wrapSource(ident.name), end: ident.end }
}

/**
 * 通用 value 解析：字符串 / 数字 / 布尔 / null / 对象 / 数组 / 函数 / 模板 / 正则 / 标识符
 */
export function parseAnyValue(
  src: string,
  pos: number
): { value: unknown; end: number } | null {
  pos = skipSpaces(src, pos)
  if (pos >= src.length) return null

  const ch = src[pos]

  if (ch === '{') return parseObjectLiteral(src, pos)
  if (ch === '[') return parseArrayLiteral(src, pos)

  const literalResult = parseLiteralValue(src, pos)
  if (literalResult) return literalResult

  // 正则字面量（如 meta: { pattern: /"/ }）：原样作为源码片段输出
  if (ch === '/') {
    const end = skipRegexLiteral(src, pos)
    if (end > pos) return { value: wrapSource(src.slice(pos, end)), end }
  }

  // JSX 元素（如 <Loading />、<ErrorBoundary>...</ErrorBoundary>）
  // 用于支持 React Router 的 hydrateFallbackElement / errorElement 等 ReactNode 属性
  if (ch === '<') {
    const jsx = readJsxElement(src, pos)
    if (jsx) return { value: wrapSource(jsx.source), end: jsx.end }
  }

  if (ch === '(') {
    const cap = captureFunctionSource(src, pos)
    if (cap) return { value: wrapFunctionSource(cap.source), end: cap.end }
  }

  return parseIdentifierValue(src, pos)
}
