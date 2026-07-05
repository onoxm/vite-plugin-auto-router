export interface ScanState {
  inString: '"' | "'" | '`' | null
  escapeCount: number
}

export function isEscaped(src: string, pos: number): boolean {
  let count = 0
  let i = pos - 1
  while (i >= 0 && src[i] === '\\') {
    count++
    i--
  }
  return count % 2 !== 0
}

export function skipStringLiteral(src: string, pos: number): number {
  const delim = src[pos]
  if (delim !== '"' && delim !== "'" && delim !== '`') return pos

  pos++
  if (delim === '`') {
    let depth = 0
    while (pos < src.length) {
      const ch = src[pos]
      if (ch === '\\' && pos + 1 < src.length) {
        pos += 2
        continue
      }
      if (ch === '$' && src[pos + 1] === '{') {
        depth++
        pos += 2
        continue
      }
      if (ch === '{' && depth > 0) {
        depth++
        pos++
        continue
      }
      if (ch === '}' && depth > 0) {
        depth--
        pos++
        continue
      }
      if (ch === '`' && depth === 0) {
        return pos + 1
      }
      pos++
    }
    return pos
  }

  while (pos < src.length) {
    const ch = src[pos]
    if (ch === '\\' && pos + 1 < src.length) {
      pos += 2
      continue
    }
    if (ch === delim) {
      return pos + 1
    }
    pos++
  }
  return pos
}

export function skipLineComment(src: string, pos: number): number {
  if (src[pos] !== '/' || src[pos + 1] !== '/') return pos
  while (pos < src.length && src[pos] !== '\n') pos++
  return pos
}

export function skipBlockComment(src: string, pos: number): number {
  if (src[pos] !== '/' || src[pos + 1] !== '*') return pos
  pos += 2
  while (pos < src.length - 1 && !(src[pos] === '*' && src[pos + 1] === '/')) {
    pos++
  }
  return pos + 2
}

export function skipSpacesAndComments(src: string, pos: number): number {
  while (pos < src.length) {
    const ch = src[pos]
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      pos++
      continue
    }
    if (ch === '/' && src[pos + 1] === '/') {
      pos = skipLineComment(src, pos)
      continue
    }
    if (ch === '/' && src[pos + 1] === '*') {
      pos = skipBlockComment(src, pos)
      continue
    }
    break
  }
  return pos
}

export function skipToEndOfStatement(src: string, pos: number): number {
  while (pos < src.length && src[pos] !== '\n' && src[pos] !== ';') pos++
  if (src[pos] === ';') pos++
  return pos
}

export function skipToEndOfLineOrSemicolon(src: string, pos: number): number {
  while (pos < src.length && src[pos] !== '\n' && src[pos] !== ';') pos++
  return pos
}

export interface ScanCallbackResult {
  continue?: boolean
  pos?: number
}

export type ScanStringCallback = (
  ch: string,
  pos: number,
  inString: '"' | "'" | '`' | null
) => ScanCallbackResult | void

export function scanStringAware(
  src: string,
  callback: ScanStringCallback,
  startPos = 0
): number {
  let pos = startPos
  let inString: '"' | "'" | '`' | null = null

  while (pos < src.length) {
    const ch = src[pos]

    if (inString) {
      if (ch === '\\' && pos + 1 < src.length) {
        const result = callback(ch, pos, inString)
        if (result !== undefined) {
          if (!result.continue) return result.pos ?? pos
          if (result.pos !== undefined) pos = result.pos
        }
        pos += 2
        continue
      }
      if (ch === inString && !isEscaped(src, pos)) {
        const result = callback(ch, pos, inString)
        if (result !== undefined) {
          if (!result.continue) return result.pos ?? pos
          if (result.pos !== undefined) pos = result.pos
        }
        inString = null
        pos++
        continue
      }
      const result = callback(ch, pos, inString)
      if (result !== undefined) {
        if (!result.continue) return result.pos ?? pos
        if (result.pos !== undefined) pos = result.pos
      }
      pos++
      continue
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      const result = callback(ch, pos, inString)
      if (result !== undefined) {
        if (!result.continue) return result.pos ?? pos
        if (result.pos !== undefined) pos = result.pos
      }
      inString = ch
      pos++
      continue
    }

    const result = callback(ch, pos, inString)
    if (result !== undefined) {
      if (!result.continue) return result.pos ?? pos
      if (result.pos !== undefined) pos = result.pos
    }
    pos++
  }

  return pos
}

export type ScanStringReverseCallback = (
  ch: string,
  pos: number,
  inString: '"' | "'" | '`' | null
) => { continue?: boolean; pos?: number } | void

export function scanStringAwareReverse(
  src: string,
  callback: ScanStringReverseCallback,
  startPos?: number
): number {
  let pos = startPos !== undefined ? startPos : src.length - 1
  let inString: '"' | "'" | '`' | null = null

  while (pos >= 0) {
    const ch = src[pos]

    if (inString) {
      if (ch === inString && !isEscaped(src, pos)) {
        const result = callback(ch, pos, inString)
        if (result !== undefined) {
          if (!result.continue) return result.pos ?? pos
          if (result.pos !== undefined) pos = result.pos
        }
        inString = null
        pos--
        continue
      }
      const result = callback(ch, pos, inString)
      if (result !== undefined) {
        if (!result.continue) return result.pos ?? pos
        if (result.pos !== undefined) pos = result.pos
      }
      pos--
      continue
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      const result = callback(ch, pos, inString)
      if (result !== undefined) {
        if (!result.continue) return result.pos ?? pos
        if (result.pos !== undefined) pos = result.pos
      }
      inString = ch
      pos--
      continue
    }

    const result = callback(ch, pos, inString)
    if (result !== undefined) {
      if (!result.continue) return result.pos ?? pos
      if (result.pos !== undefined) pos = result.pos
    }
    pos--
  }

  return pos
}

export function findMatchingBracket(
  src: string,
  openIdx: number,
  open: string,
  close: string
): number {
  let depth = 1
  let pos = openIdx + 1
  while (pos < src.length && depth > 0) {
    const ch = src[pos]
    if (ch === '"' || ch === "'" || ch === '`') {
      pos = skipStringLiteral(src, pos)
      continue
    }
    if (ch === '/' && src[pos + 1] === '/') {
      pos = skipLineComment(src, pos)
      continue
    }
    if (ch === '/' && src[pos + 1] === '*') {
      pos = skipBlockComment(src, pos)
      continue
    }
    if (ch === open) {
      depth++
      pos++
      continue
    }
    if (ch === close) {
      depth--
      if (depth === 0) return pos
      pos++
      continue
    }
    pos++
  }
  return -1
}
