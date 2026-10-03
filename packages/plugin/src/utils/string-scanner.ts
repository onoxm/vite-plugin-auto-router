/**
 * 空白字符判定 —— 全仓库**唯一维护点**
 * @description 语义与 JS 正则 `\s` 完全一致（含 `\u00a0` 等 Unicode 空白），只是把散在
 *              4 个文件里的 `/\s/` 字面量收敛到一处：此前 `core/scanner.ts`、
 *              `parser/tokenizer.ts`、`utils/minify-function.ts`（两处）与
 *              `scripts/dts-postprocess.ts` 各自内联同一套判定，改一处要记得改五处。
 */
const WHITESPACE_REGEX = /\s/

export const isWhitespaceChar = (ch: string): boolean =>
  ch !== undefined && WHITESPACE_REGEX.test(ch)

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

/** 跳到行尾或语句分隔符（`;`）为止，不消费分隔符 */
export function skipToEndOfLineOrSemicolon(src: string, pos: number): number {
  while (pos < src.length && src[pos] !== '\n' && src[pos] !== ';') pos++
  return pos
}

/**
 * 跳到语句结束：与 `skipToEndOfLineOrSemicolon` 的唯一差别是把末尾的 `;` 一并消费掉
 * @description 两者原先各写一份逐字符循环，只差一个 `if (src[pos] === ';') pos++`；
 *              这里让「怎么找行尾」只有一处实现，语句级语义在其上叠加一层。
 */
export function skipToEndOfStatement(src: string, pos: number): number {
  const end = skipToEndOfLineOrSemicolon(src, pos)
  return src[end] === ';' ? end + 1 : end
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

/**
 * 逐字符扫描，按字符串字面量状态回调
 * @param initialInString 进入扫描时尚未闭合的字符串定界符。用于跨行扫描：
 *                        上一行未闭合的模板字面量必须继续按字符串文本回调，
 *                        否则其中的 `//` 会被误判为行注释。
 */
export function scanStringAware(
  src: string,
  callback: ScanStringCallback,
  startPos = 0,
  initialInString: '"' | "'" | '`' | null = null
): number {
  let pos = startPos
  let inString: '"' | "'" | '`' | null = initialInString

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
      if (ch === inString) {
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
