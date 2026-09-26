// 直接引 tokenizer 而非 '../parser' barrel：barrel 会连带引入 config-parser →
// object-parser，而 object-parser 又反过来引本文件，形成循环依赖
import {
  findMatchingBracket,
  readIdentifier,
  skipSpaces
} from '../parser/tokenizer'
import { isIdentifierChar } from './identifier-char'
import { scanBracketDepthBackward } from './scan-state'
import {
  scanStringAware,
  skipBlockComment,
  skipStringLiteral
} from './string-scanner'

// ============================================================================
// 字符串工具函数
// ============================================================================

/** 压缩空白：仅压缩字符串字面量外的连续空白为单个空格，保留字符串内部空白 */
function minifyWhitespace(src: string): string {
  const result: string[] = []
  let prevWasSpace = false

  scanStringAware(src, (ch, pos, inString) => {
    if (inString) {
      result.push(ch)
      if (ch === '\\' && pos + 1 < src.length) {
        result.push(src[pos + 1])
      }
      prevWasSpace = false
      return
    }

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      if (!prevWasSpace) {
        result.push(' ')
        prevWasSpace = true
      }
      return
    }

    result.push(ch)
    prevWasSpace = false
  })

  return result.join('').trim()
}

/**
 * 移除单行代码中的行注释，保留字符串字面量和块注释
 * @param initialInString 进入本行时尚未闭合的字符串定界符（跨行模板字面量）。
 *                        这段属于字符串文本，其中的 `//`、`/*` 是内容而非注释，
 *                        必须整段透传，直到本行内出现闭合定界符为止。
 */
function stripLineComment(
  line: string,
  initialInString: '"' | "'" | '`' | null
): string {
  const result: string[] = []
  let pos = 0
  let openString = initialInString

  while (pos < line.length) {
    const ch = line[pos]

    if (openString) {
      result.push(ch)
      if (ch === '\\' && pos + 1 < line.length) {
        result.push(line[pos + 1])
        pos += 2
        continue
      }
      if (ch === openString) openString = null
      pos++
      continue
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      const end = skipStringLiteral(line, pos)
      result.push(line.substring(pos, end))
      pos = end
      continue
    }

    if (ch === '/' && line[pos + 1] === '*') {
      const end = skipBlockComment(line, pos)
      result.push(line.substring(pos, end))
      pos = end
      continue
    }

    if (ch === '/' && line[pos + 1] === '/') {
      break
    }

    result.push(ch)
    pos++
  }

  return result.join('')
}

function getLastNonWhitespace(line: string): string {
  const trimmed = line.trim()
  if (trimmed.length === 0) return ''

  let lastNonSpaceOutsideString = ''

  scanStringAware(trimmed, (ch, _pos, inString) => {
    const isClosingQuote = inString !== null && ch === inString
    if ((!inString || isClosingQuote) && ch !== ' ' && ch !== '\t') {
      lastNonSpaceOutsideString = ch
    }
  })

  return lastNonSpaceOutsideString
}

function endsWithAssignment(line: string): boolean {
  const trimmed = line.trim()
  if (trimmed.length === 0) return false

  let lastCodeCharPos = -1
  let secondLastCodeCharPos = -1

  scanStringAware(trimmed, (ch, pos, inString) => {
    const isClosingQuote = inString !== null && ch === inString
    if ((!inString || isClosingQuote) && ch !== ' ' && ch !== '\t') {
      secondLastCodeCharPos = lastCodeCharPos
      lastCodeCharPos = pos
    }
  })

  if (lastCodeCharPos < 0) return false
  const lastCodeChar = trimmed[lastCodeCharPos]

  if (
    lastCodeChar === '>' &&
    secondLastCodeCharPos >= 0 &&
    trimmed[secondLastCodeCharPos] === '='
  ) {
    return true
  }

  if (lastCodeChar === '=') {
    return true
  }

  return false
}

function getContextBefore(line: string, openBracePos: number): string {
  return line.substring(0, openBracePos)
}

function isInsideObjectLiteral(
  currentBraceDepth: number,
  objectDepths: Set<number>
): boolean {
  return objectDepths.has(currentBraceDepth)
}

// ============================================================================
// 泛型处理
// ============================================================================

export function ensureTrailingCommaInSingleGeneric(str: string): string {
  const parts: string[] = []

  scanStringAware(str, (ch, pos, inString) => {
    if (inString) {
      parts.push(ch)
      if (ch === '\\' && pos + 1 < str.length) {
        parts.push(str[pos + 1])
      }
      return
    }

    if (ch === '<') {
      const prevChar = pos > 0 ? str[pos - 1] : ' '
      const isBeforeOk =
        prevChar === ' ' ||
        prevChar === '\t' ||
        prevChar === '\n' ||
        prevChar === '\r' ||
        prevChar === '=' ||
        prevChar === '(' ||
        prevChar === ',' ||
        prevChar === ':' ||
        prevChar === '{' ||
        prevChar === ';' ||
        prevChar === '|' ||
        prevChar === '&' ||
        prevChar === '!' ||
        prevChar === '?'

      if (isBeforeOk) {
        const identStart = pos + 1
        let j = identStart
        while (j < str.length && isIdentifierChar(str[j])) j++

        if (j > identStart) {
          let k = j
          while (k < str.length && (str[k] === ' ' || str[k] === '\t')) k++

          if (k < str.length && str[k] === '>') {
            // 区分泛型与 JSX：
            // - 泛型 <T>(params) => ... 的 > 后面紧跟 ( （函数参数）
            // - JSX <div>children</div> 的 > 后面跟子节点或 < （闭合标签）
            // 只有泛型才需要插入逗号消歧义，JSX 元素绝不能修改
            const afterClose = k + 1
            const isGeneric = afterClose < str.length && str[afterClose] === '('
            if (isGeneric) {
              const identifier = str.substring(identStart, j)
              const looksLikeGeneric =
                /^[A-Z]/.test(identifier) || identifier.length > 1

              if (looksLikeGeneric) {
                parts.push('<', identifier, ',>')
                return { continue: true, pos: k }
              }
            }
          }

          if (k < str.length && str[k] === ',') {
            parts.push(ch)
            return
          }
        }
      }
    }

    parts.push(ch)
  })

  return parts.join('')
}

// ============================================================================
// 函数块检测
// ============================================================================

function isBlockBeforeContext(context: string): boolean {
  const trimmed = context.trim()
  if (trimmed.length === 0) return false

  if (trimmed.endsWith('=>')) return true
  if (/function\s*\*?\s*(\([^)]*\)\s*)?$/.test(trimmed)) return true

  let pos = trimmed.length - 1
  while (pos >= 0 && /\s/.test(trimmed[pos])) pos--

  while (pos >= 0) {
    const ch = trimmed[pos]
    if (ch === ')' || ch === ']') {
      const openCh = ch === ')' ? '(' : '['
      let depth = 1
      pos--
      while (pos >= 0 && depth > 0) {
        if (trimmed[pos] === ch) depth++
        else if (trimmed[pos] === openCh) depth--
        pos--
      }
      while (pos >= 0 && /\s/.test(trimmed[pos])) pos--
    } else {
      break
    }
  }

  const keywordEnd = pos + 1
  while (pos >= 0 && isIdentifierChar(trimmed[pos])) pos--
  const keywordStart = pos + 1
  const lastKeyword =
    keywordStart < keywordEnd ? trimmed.substring(keywordStart, keywordEnd) : ''

  if (
    [
      'if',
      'for',
      'while',
      'switch',
      'catch',
      'do',
      'else',
      'finally',
      'try',
      'class',
      'case'
    ].includes(lastKeyword)
  ) {
    return true
  }

  return false
}

function findFunctionBlock(
  src: string
): { braceStart: number; braceEnd: number } | null {
  const trimmed = src.trim()
  if (!trimmed.endsWith('}')) return null

  let result: { braceStart: number; braceEnd: number } | null = null

  scanBracketDepthBackward(trimmed, (ch, pos, state) => {
    if (ch === '{' && state.braceDepth === 0) {
      const before = trimmed.substring(0, pos).trim()
      if (before.endsWith('=>') || before.endsWith(')')) {
        const braceEnd = findMatchingBracket(trimmed, pos, '{', '}')
        if (braceEnd >= 0) {
          result = { braceStart: pos, braceEnd }
        }
      }
      return { continue: false }
    }
  })

  return result
}

// ============================================================================
// 函数体处理
// ============================================================================

function scanLineForState(
  line: string,
  state: {
    inString: '"' | "'" | '`' | null
    braceDepth: number
    parenDepth: number
    bracketDepth: number
  },
  objectDepths: Set<number>
): void {
  // 行首已在字符串内部时（跨行模板字面量），续行仍须按字符串文本处理，
  // 否则其中的 `//` 会被当成行注释、括号也会被当成代码
  scanStringAware(
    line,
    (ch, pos, inString) => {
      if (inString) {
        // scanStringAware 保证 ch === inString 时是未转义的结束引号
        state.inString = ch === inString ? null : inString
        return
      }

      state.inString = null

      if (ch === '{') {
        const newDepth = state.braceDepth + 1
        const beforeContext = getContextBefore(line, pos)
        if (!isBlockBeforeContext(beforeContext)) {
          objectDepths.add(newDepth)
        }
        state.braceDepth = newDepth
      } else if (ch === '}') {
        objectDepths.delete(state.braceDepth)
        state.braceDepth--
      } else if (ch === '(') {
        state.parenDepth++
      } else if (ch === ')') {
        state.parenDepth--
      } else if (ch === '[') {
        state.bracketDepth++
      } else if (ch === ']') {
        state.bracketDepth--
      }
    },
    0,
    state.inString
  )
}

function processBody(content: string): string {
  const lines = content.split(/\r?\n/)

  const state = {
    inString: null as '"' | "'" | '`' | null,
    braceDepth: 0,
    parenDepth: 0,
    bracketDepth: 0
  }
  const objectDepths = new Set<number>()

  const processedLines: string[] = []
  /** 该行行尾是否停在字符串内部（决定与下一行之间的换行是否属于字符串内容） */
  const endsInString: boolean[] = []

  for (const rawLine of lines) {
    // 进入本行时已在字符串内部（跨行模板字面量）：整行都是字符串内容 ——
    // 不能 trim（会吃掉缩进），也不能剥行注释（其中的 `//` 是内容而非注释）
    const startedInString = state.inString !== null
    const line = startedInString
      ? stripLineComment(rawLine, state.inString)
      : stripLineComment(rawLine.trim(), state.inString).trim()
    if (!line && !startedInString) continue

    const prevState = {
      inString: state.inString,
      braceDepth: state.braceDepth,
      parenDepth: state.parenDepth,
      bracketDepth: state.bracketDepth
    }

    const lastChar = getLastNonWhitespace(line)

    // 先扫描当前行，更新 state（用于判断括号是否在当前行关闭）
    scanLineForState(line, state, objectDepths)

    let needsSemicolon = true

    // 行尾仍停在字符串内部时不能补分号：那里不是语句边界，
    // 补上的 `;` 会被写进模板字面量的内容里
    if (state.inString) {
      needsSemicolon = false
    }

    // 使用当前行处理后的状态：如果当前行关闭了所有括号，应视为完整语句
    if (state.parenDepth > 0 || state.bracketDepth > 0) {
      needsSemicolon = false
    }

    if (prevState.braceDepth > 0 && lastChar !== '}') {
      if (isInsideObjectLiteral(prevState.braceDepth, objectDepths)) {
        needsSemicolon = false
      }
    }

    if (lastChar === '(' || lastChar === '[' || lastChar === '{') {
      needsSemicolon = false
    }

    if (lastChar === ';') {
      needsSemicolon = false
    }

    if (lastChar === ',') {
      needsSemicolon = false
    }

    if (lastChar === ':') {
      needsSemicolon = false
    }

    if (endsWithAssignment(line)) {
      needsSemicolon = false
    }

    if (lastChar === '}') {
      const beforeContext = getContextBefore(line, line.length - 1)
      const trimmedBefore = beforeContext.trim()
      if (trimmedBefore.endsWith('=>') || trimmedBefore.endsWith(')')) {
        needsSemicolon = false
      }
    }

    let processedLine = line + (needsSemicolon ? ';' : '')

    // 合并相邻分号：当前行以 ; 开头（如 IIFE 的防御性分号）且上一行已以 ; 结尾时，
    // 去掉当前行行首的 ;。上一行的 ; 已终止语句，ASI 不会再把 ( 视为函数调用，因此防御性分号冗余。
    if (processedLine.startsWith(';') && processedLines.length > 0) {
      const prev = processedLines[processedLines.length - 1]
      if (prev.endsWith(';')) {
        processedLine = processedLine.slice(1)
      }
    }

    processedLines.push(processedLine)
    endsInString.push(state.inString !== null)
  }

  // 行尾停在字符串内部时，两行之间原本的换行属于字符串内容，必须还原为 `\n`：
  // 直接 `join(' ')` 会把模板字面量里的换行悄悄变成空格
  let joined = ''
  for (let i = 0; i < processedLines.length; i++) {
    if (i > 0) joined += endsInString[i - 1] ? '\n' : ' '
    joined += processedLines[i]
  }

  return minifyWhitespace(joined)
}

// ============================================================================
// 主压缩函数
// ============================================================================

export function convertFunctionToArrow(str: string): string {
  let index = skipSpaces(str, 0)

  let hasAsync = false
  const ident = readIdentifier(str, index)
  if (ident && ident.name === 'async') {
    hasAsync = true
    index = skipSpaces(str, ident.end)
  }

  if (index < str.length && str[index] === '(') {
    const parenEnd = findMatchingBracket(str, index, '(', ')')
    if (parenEnd >= 0) {
      const afterArrow = skipSpaces(str, parenEnd + 1)
      if (str[afterArrow] === '=' && str[afterArrow + 1] === '>') {
        return str
      }
    }
  }

  const firstParen = str.indexOf('(')
  if (firstParen === -1) return str

  const lastParen = findMatchingBracket(str, firstParen, '(', ')')
  if (lastParen < 0) return str

  const params = str.slice(firstParen, lastParen + 1)
  const body = str.slice(lastParen + 1)

  return (hasAsync ? 'async ' : '') + params + ' => ' + body
}

export const minifyFunctionSource = (src: string): string => {
  const trimmed = src.trim()

  const blockInfo = findFunctionBlock(trimmed)
  if (!blockInfo) {
    return minifyWhitespace(trimmed)
  }

  const { braceStart, braceEnd } = blockInfo
  const header = trimmed.substring(0, braceStart + 1)
  const body = trimmed.substring(braceStart + 1, braceEnd)
  const footer = trimmed.substring(braceEnd)

  const headerMinified = minifyWhitespace(header)
  const footerMinified = minifyWhitespace(footer)

  const bodyMinified = processBody(body)

  const minified = minifyWhitespace(
    `${headerMinified} ${bodyMinified} ${footerMinified}`
  )

  return ensureTrailingCommaInSingleGeneric(minified)
}
