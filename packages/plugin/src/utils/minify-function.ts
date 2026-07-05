import { findMatchingBracket, readIdentifier, skipSpaces } from '../parser'

// ============================================================================
// 字符串工具函数
// ============================================================================

function getLastNonWhitespace(line: string): string {
  const trimmed = line.trim()
  if (trimmed.length === 0) return ''

  let pos = 0
  let inString: null | string = null
  let lastNonSpaceOutsideString = ''

  while (pos < trimmed.length) {
    const ch = trimmed[pos]
    if (inString) {
      if (ch === '\\' && pos + 1 < trimmed.length) {
        pos += 2
        continue
      }
      if (ch === inString) {
        inString = null
      }
      pos++
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inString = ch
      pos++
      continue
    }
    if (ch !== ' ' && ch !== '\t') {
      lastNonSpaceOutsideString = ch
    }
    pos++
  }
  return lastNonSpaceOutsideString
}

function endsWithAssignment(line: string): boolean {
  const trimmed = line.trim()
  if (trimmed.length === 0) return false

  let pos = 0
  let inStringLocal: null | string = null
  let lastCodeCharPos = -1
  let secondLastCodeCharPos = -1

  while (pos < trimmed.length) {
    const ch = trimmed[pos]
    if (inStringLocal) {
      if (ch === '\\' && pos + 1 < trimmed.length) {
        pos += 2
        continue
      }
      if (ch === inStringLocal) inStringLocal = null
      pos++
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStringLocal = ch
      pos++
      continue
    }
    if (ch !== ' ' && ch !== '\t') {
      secondLastCodeCharPos = lastCodeCharPos
      lastCodeCharPos = pos
    }
    pos++
  }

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
  let i = 0
  let inString: null | string = null
  let inTemplate = false

  while (i < str.length) {
    const ch = str[i]

    if (inString) {
      if (ch === '\\' && i + 1 < str.length) {
        parts.push(ch, str[i + 1])
        i += 2
        continue
      }
      if (ch === inString) inString = null
      parts.push(ch)
      i++
      continue
    }

    if (inTemplate) {
      if (ch === '\\' && i + 1 < str.length) {
        parts.push(ch, str[i + 1])
        i += 2
        continue
      }
      if (ch === '`') inTemplate = false
      parts.push(ch)
      i++
      continue
    }

    if (ch === '"' || ch === "'") {
      inString = ch
      parts.push(ch)
      i++
      continue
    }

    if (ch === '`') {
      inTemplate = true
      parts.push(ch)
      i++
      continue
    }

    if (ch === '<') {
      const prevChar = i > 0 ? str[i - 1] : ' '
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
        const identStart = i + 1
        let j = identStart
        while (j < str.length && /[A-Za-z0-9_$]/.test(str[j])) j++

        if (j > identStart) {
          let k = j
          while (k < str.length && (str[k] === ' ' || str[k] === '\t')) k++

          if (k < str.length && str[k] === '>') {
            const identifier = str.substring(identStart, j)
            const looksLikeGeneric =
              /^[A-Z]/.test(identifier) || identifier.length > 1

            if (looksLikeGeneric) {
              parts.push('<', identifier, ',>')
              i = k + 1
              continue
            }
          }

          if (k < str.length && str[k] === ',') {
            parts.push(ch)
            i++
            continue
          }
        }
      }
    }

    parts.push(ch)
    i++
  }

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
  while (pos >= 0 && /[a-zA-Z0-9_$]/.test(trimmed[pos])) pos--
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

  let depth = 0
  let inString: '"' | "'" | '`' | null = null
  for (let i = trimmed.length - 1; i >= 0; i--) {
    const ch = trimmed[i]

    if (inString) {
      if (ch === inString) {
        let escapeCount = 0
        let j = i - 1
        while (j >= 0 && trimmed[j] === '\\') {
          escapeCount++
          j--
        }
        if (escapeCount % 2 === 0) {
          inString = null
        }
      }
      continue
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      inString = ch
      continue
    }

    if (ch === '}') depth++
    else if (ch === '{') {
      depth--
      if (depth === 0) {
        const before = trimmed.substring(0, i).trim()
        if (before.endsWith('=>') || before.endsWith(')')) {
          const braceEnd = findMatchingBracket(trimmed, i, '{', '}')
          if (braceEnd >= 0) return { braceStart: i, braceEnd }
        }
        return null
      }
    }
  }
  return null
}

// ============================================================================
// 函数体处理
// ============================================================================

function scanLineForState(
  line: string,
  state: {
    inString: null | string
    braceDepth: number
    parenDepth: number
    bracketDepth: number
  },
  objectDepths: Set<number>
): void {
  let pos = 0
  while (pos < line.length) {
    const ch = line[pos]

    if (state.inString) {
      if (ch === '\\' && pos + 1 < line.length) {
        pos += 2
        continue
      }
      if (ch === state.inString) {
        state.inString = null
      }
      pos++
      continue
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      state.inString = ch
      pos++
      continue
    }

    if (ch === '{') {
      const newDepth = state.braceDepth + 1
      const beforeContext = getContextBefore(line, pos)
      if (!isBlockBeforeContext(beforeContext)) {
        objectDepths.add(newDepth)
      }
      state.braceDepth = newDepth
      pos++
      continue
    }

    if (ch === '}') {
      objectDepths.delete(state.braceDepth)
      state.braceDepth--
      pos++
      continue
    }

    if (ch === '(') {
      state.parenDepth++
      pos++
      continue
    }
    if (ch === ')') {
      state.parenDepth--
      pos++
      continue
    }
    if (ch === '[') {
      state.bracketDepth++
      pos++
      continue
    }
    if (ch === ']') {
      state.bracketDepth--
      pos++
      continue
    }

    pos++
  }
}

function processBody(content: string): string {
  const lines = content.split(/\r?\n/)

  const state = {
    inString: null as null | string,
    braceDepth: 0,
    parenDepth: 0,
    bracketDepth: 0
  }
  const objectDepths = new Set<number>()

  const processedLines: string[] = []

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue

    const prevState = {
      inString: state.inString,
      braceDepth: state.braceDepth,
      parenDepth: state.parenDepth,
      bracketDepth: state.bracketDepth
    }

    const lastChar = getLastNonWhitespace(line)

    let needsSemicolon = true

    if (prevState.inString) {
      needsSemicolon = false
    }

    if (prevState.parenDepth > 0 || prevState.bracketDepth > 0) {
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
      const curDepth = prevState.braceDepth
      if (curDepth > 0 && objectDepths.has(curDepth)) {
        if (curDepth > 1) {
          needsSemicolon = false
        }
      } else {
        if (curDepth > 1 && objectDepths.has(curDepth - 1)) {
          needsSemicolon = false
        }
      }
    }

    processedLines.push(line + (needsSemicolon ? ';' : ''))

    scanLineForState(line, state, objectDepths)
  }

  return processedLines.join(' ').replace(/\s+/g, ' ').trim()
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
    return trimmed.replace(/\s+/g, ' ').trim()
  }

  const { braceStart, braceEnd } = blockInfo
  const header = trimmed.substring(0, braceStart + 1)
  const body = trimmed.substring(braceStart + 1, braceEnd)
  const footer = trimmed.substring(braceEnd)

  const headerMinified = header.replace(/\s+/g, ' ').trim()
  const footerMinified = footer.replace(/\s+/g, ' ').trim()

  const bodyMinified = processBody(body)

  const minified =
    `${headerMinified} ${bodyMinified} ${footerMinified}`.replace(/\s+/g, ' ')

  return ensureTrailingCommaInSingleGeneric(minified)
}
