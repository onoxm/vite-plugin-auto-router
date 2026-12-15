import { isIdentifierChar } from './identifier-char'

/**
 * 空白字符判定 —— 全仓库**唯一维护点**
 * @description 语义与 JS 正则 `\s` 完全一致（含 `\u00a0` 等 Unicode 空白），只是把散在
 *              4 个文件里的 `/\s/` 字面量收敛到一处：此前 `core/scanner.ts`、
 *              `parser/tokenizer.ts`、`parser/minify-function.ts`（两处）与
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

/** 允许正则字面量紧跟在后面的关键词（`return /re/`、`typeof /re/` 等） */
const REGEX_PRECEDING_KEYWORDS = new Set([
  'return',
  'typeof',
  'instanceof',
  'in',
  'of',
  'new',
  'delete',
  'void',
  'do',
  'else',
  'case',
  'throw',
  'yield',
  'await'
])

/** 允许正则字面量紧跟在后面的运算符 / 分隔符 / 开括号 */
const REGEX_PRECEDING_OPERATORS = new Set([
  '(',
  ',',
  '=',
  ':',
  '[',
  '{',
  '}',
  ';',
  '!',
  '&',
  '|',
  '?',
  '+',
  '-',
  '*',
  '%',
  '^',
  '~'
])

/**
 * 判断 `src[slashPos]` 处的 `/` 是否可能是一个正则字面量的开始
 * @description `/` 在 JS 里既可能是除号、注释起始，也可能是正则字面量，语法上要靠
 *              「前一个有效记号」区分。这里取**保守**判据：前一个有效字符是运算符 /
 *              分隔符 / 开括号，或前一个词属于 `REGEX_PRECEDING_KEYWORDS`（`return`
 *              等表达式可跟在后面的关键词）时才算正则开始；标识符、数字、`)`、`]`、
 *              字符串收尾一律算除号。
 *              两个专门排除的相邻字符：`<` 后按除号处理，否则 JSX 的 `</div>` 会被当成
 *              正则开始，从标签名一路找到同行的下一个 `/` 才收尾；`>` 只在构成箭头
 *              `=>` 时才算（箭头表达式体直接是正则，如 `() => /x/.test(s)`）。
 */
function isRegexLiteralStart(src: string, slashPos: number): boolean {
  let i = slashPos - 1
  while (i >= 0 && isWhitespaceChar(src[i])) i--
  if (i < 0) return true

  const prev = src[i]
  if (isIdentifierChar(prev)) {
    // 回看整个词：`a / b` 的 `a` 是除号，`return /re/` 的 `return` 才是正则
    let wordStart = i
    while (wordStart >= 0 && isIdentifierChar(src[wordStart])) wordStart--
    return REGEX_PRECEDING_KEYWORDS.has(src.slice(wordStart + 1, i + 1))
  }
  // `=>` 之后（箭头函数表达式体是正则）；`>` 的其余情形按比较运算符处理
  if (prev === '>' && src[i - 1] === '=') return true
  return REGEX_PRECEDING_OPERATORS.has(prev)
}

/**
 * 跳过正则字面量 `/.../flags`
 * @description 正则内部的 `"` `'` `` ` `` 不是字符串定界符，必须整体跳过 —— 否则向后的
 *              字符串扫描会把这些引号当定界符，把后面的代码吞进「字符串」里
 *              （`/(?:from|import)\s*"(\/[^"]+)"/g` 这类字面量就会让紧随其后的
 *              `export default` 消失，见 `hasDefaultExportInContent` 的调用方注释）。
 *              反斜杠转义、字符组 `[...]`（组内的 `/` 不闭合正则）按词法处理；
 *              正则字面量不能跨行，未在同一行闭合时返回原位置，按非正则处理。
 * @returns 正则字面量（含 flags）结束后的位置；`pos` 处不是正则字面量时原样返回
 */
export function skipRegexLiteral(src: string, pos: number): number {
  if (src[pos] !== '/') return pos
  // `//` 与 `/*` 是注释，交给 skipLineComment / skipBlockComment
  if (src[pos + 1] === '/' || src[pos + 1] === '*') return pos
  if (!isRegexLiteralStart(src, pos)) return pos

  let i = pos + 1
  let inClass = false
  while (i < src.length) {
    const ch = src[i]
    if (ch === '\\') {
      i += 2
      continue
    }
    if (ch === '\n' || ch === '\r') return pos
    if (inClass) {
      if (ch === ']') inClass = false
      i++
      continue
    }
    if (ch === '[') {
      inClass = true
      i++
      continue
    }
    if (ch === '/') {
      i++
      while (i < src.length && isIdentifierChar(src[i])) i++
      return i
    }
    i++
  }
  return pos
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

/**
 * 扫描上下文：`null` 表示代码，引号字符表示在字符串字面量内，
 * `'/'` 表示在正则字面量内 —— 后两种情形回调都必须把字符原样透传，
 * 它们内部的空白与括号是源码内容，不是可压缩 / 可配对的代码结构
 */
export type ScanContext = '"' | "'" | '`' | '/' | null

export type ScanStringCallback = (
  ch: string,
  pos: number,
  context: ScanContext
) => ScanCallbackResult | void

/**
 * 逐字符扫描，按字符串 / 正则字面量状态回调
 * @param initialInString 进入扫描时尚未闭合的字符串定界符。用于跨行扫描：
 *                        上一行未闭合的模板字面量必须继续按字符串文本回调，
 *                        否则其中的 `//` 会被误判为行注释。
 *                        正则不能跨行，实际只会传引号或 null（类型按 `ScanContext` 收口）。
 * @description 正则字面量整体按内容透传（`/a  b/` 里的连续空格是正则语义的一部分，
 *              压成 `/a b/` 就变了；`/(?:a){2}/` 里的括号也不是代码结构），
 *              与字符串同样以非 null 的 context 上报，结束位置由 `skipRegexLiteral` 给出。
 */
export function scanStringAware(
  src: string,
  callback: ScanStringCallback,
  startPos = 0,
  initialInString: ScanContext = null
): number {
  let pos = startPos
  let inString: ScanContext = initialInString
  /** 正则字面量的结束位置；> 0 表示当前正处于正则字面量内部 */
  let regexEnd = -1

  while (pos < src.length) {
    const ch = src[pos]

    if (regexEnd > 0) {
      const isEscaped = ch === '\\' && pos + 1 < src.length
      const result = callback(ch, pos, '/')
      if (result !== undefined) {
        if (!result.continue) return result.pos ?? pos
        if (result.pos !== undefined) pos = result.pos
      }
      pos += isEscaped ? 2 : 1
      if (pos >= regexEnd) regexEnd = -1
      continue
    }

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

    if (ch === '/') {
      const end = skipRegexLiteral(src, pos)
      if (end > pos) {
        // 起始 `/` 与字符串的起始引号一致：此时还不算「内容」，以代码上下文上报
        const result = callback(ch, pos, inString)
        if (result !== undefined) {
          if (!result.continue) return result.pos ?? pos
          if (result.pos !== undefined) pos = result.pos
        }
        regexEnd = end
        pos++
        continue
      }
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

/**
 * 从 `openIdx` 处的开括号找到配对的闭括号
 * @description 字符串、注释、正则字面量都要整体跳过：它们内部可能含有与
 *              `open` / `close` 同形的字符（`/[{}]/`、`"{a}"` 等），
 *              当成配对字符会让深度计算错位。正则见 `skipRegexLiteral`。
 */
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
    if (ch === '/') {
      // 上面的注释分支已排除 `//` `/*`，这里的 `/` 只可能是正则或除号
      const afterRegex = skipRegexLiteral(src, pos)
      if (afterRegex > pos) {
        pos = afterRegex
        continue
      }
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
