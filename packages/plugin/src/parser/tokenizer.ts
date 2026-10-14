// ============================================================
// 底层：字符级扫描工具
// ============================================================

import {
  isIdentifierChar,
  isIdentifierCharCode,
  isIdentifierStartCharCode,
  isJsxAttrNameCharCode
} from '../utils/identifier-char'
import {
  findMatchingBracket,
  isWhitespaceChar,
  skipBlockComment,
  skipLineComment,
  skipRegexLiteral,
  skipStringLiteral as skipStrLiteral
} from '../utils/string-scanner'

export {
  findMatchingBracket,
  skipStringLiteral,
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
  // 越界索引的 charCodeAt 返回 NaN，比较全部为 false，等价于原来的 pos < src.length 判断
  if (!isIdentifierStartCharCode(src.charCodeAt(pos))) return null

  pos++
  while (pos < src.length && isIdentifierCharCode(src.charCodeAt(pos))) {
    pos++
  }
  return { name: src.slice(start, pos), end: pos }
}

/**
 * 从 pos 位置读取一个"顶层表达式"到其自然结尾
 * 用于 () => await { ... } 或类似场景，正确处理嵌套对象、数组、括号
 * 终止条件：遇到顶级的逗号 / 分号 / 任意右括号（`)`、`]`、`}`）或字符串末尾
 * @description 字符串、注释、正则字面量都要整体跳过 —— 正则里的 `,` `;` `)` 等
 *              不是表达式的终止符（`/a,b/` 曾在这里被截成 `/a`），见 `skipRegexLiteral`
 */
export function readAnyExpression(src: string, pos: number): number {
  let i = pos
  let depth = 0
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
    if (ch === '/') {
      // 上面的注释分支已排除 `//` `/*`，这里的 `/` 只可能是正则或除号
      const afterRegex = skipRegexLiteral(src, i)
      if (afterRegex > i) {
        i = afterRegex
        continue
      }
    }
    if (ch === '(' || ch === '{' || ch === '[') {
      depth++
      i++
      continue
    }
    if (ch === ')' || ch === '}' || ch === ']') {
      if (depth > 0) {
        depth--
        i++
        if (depth === 0) return i
        continue
      }
      // depth 为 0：右括号不在本表达式内，表达式到此结束
      return i
    }
    if (depth === 0) {
      if (ch === ',' || ch === ';') return i
    }
    i++
  }
  return i
}

// ============================================================
// JSX 解析：支持配置文件中的 React 元素值
// 如 hydrateFallbackElement: <Loading />、errorElement: <ErrorBoundary />
// ============================================================

/**
 * 读取 JSX 标签名（支持 Foo.Bar.Baz 成员表达式形式）
 */
function readJsxName(
  src: string,
  pos: number
): { name: string; end: number } | null {
  const ident = readIdentifier(src, pos)
  if (!ident) return null
  let name = ident.name
  let end = ident.end
  while (end < src.length && src[end] === '.') {
    const next = readIdentifier(src, end + 1)
    if (!next) break
    name += '.' + next.name
    end = next.end
  }
  return { name, end }
}

/**
 * 跳过 JSX 属性区，定位 > 或 />
 * 返回结束位置（> 之后）与是否自闭合
 */
function skipJsxAttributes(
  src: string,
  pos: number
): { end: number; selfClosed: boolean } | null {
  let i = pos
  while (i < src.length) {
    while (i < src.length && isWhitespaceChar(src[i])) i++
    if (i >= src.length) return null

    const ch = src[i]

    // 自闭合 />
    if (ch === '/' && src[i + 1] === '>') {
      return { end: i + 2, selfClosed: true }
    }
    // 开始标签结束 >
    if (ch === '>') {
      return { end: i + 1, selfClosed: false }
    }
    // 展开属性 {...spread}
    if (ch === '{') {
      const end = findMatchingBracket(src, i, '{', '}')
      if (end < 0) return null
      i = end + 1
      continue
    }
    // 字符串（属性值）
    if (ch === '"' || ch === "'") {
      i = skipStrLiteral(src, i)
      continue
    }
    // 属性名（标识符、data-xxx、aria-xxx、xmlns:xxx 等）
    const start = i
    while (i < src.length && isJsxAttrNameCharCode(src.charCodeAt(i))) i++
    if (i === start) {
      i++
      continue
    }
    // 等号与属性值
    let j = i
    while (j < src.length && isWhitespaceChar(src[j])) j++
    if (src[j] === '=') {
      j++
      while (j < src.length && isWhitespaceChar(src[j])) j++
      if (src[j] === '"' || src[j] === "'") {
        j = skipStrLiteral(src, j)
      } else if (src[j] === '{') {
        const end = findMatchingBracket(src, j, '{', '}')
        if (end < 0) return null
        j = end + 1
      } else {
        // 无引号值（罕见）：读到空白或 >
        while (
          j < src.length &&
          !isWhitespaceChar(src[j]) &&
          src[j] !== '>' &&
          !(src[j] === '/' && src[j + 1] === '>')
        )
          j++
      }
      i = j
    }
  }
  return null
}

/**
 * 读取一个完整的 JSX 元素
 * 支持：<Comp />、<Comp></Comp>、<Comp>...children...</Comp>、嵌套与属性
 * 不支持 JSX 片段 <>...</>（无标签名，配置文件场景罕见）
 *
 * @returns 原始源码片段 + 结束位置；非 JSX（如比较运算 a < b）返回 null
 */
export function readJsxElement(
  src: string,
  pos: number
): { source: string; end: number } | null {
  if (src[pos] !== '<') return null
  const start = pos
  let i = pos + 1

  // 排除：闭合标签 </、JSX 注释 <!--、空片段 <>
  if (src[i] === '/' || src[i] === '!' || src[i] === '>') return null

  // 标签名必须以合法标识符字符开头（排除 < 数字、< 空格 等非 JSX 场景）
  if (i >= src.length || !isIdentifierChar(src[i])) return null

  const tagName = readJsxName(src, i)
  if (!tagName) return null
  i = tagName.end

  const attrResult = skipJsxAttributes(src, i)
  if (!attrResult) return null
  i = attrResult.end

  if (attrResult.selfClosed) {
    return { source: src.slice(start, i), end: i }
  }

  // 读取子节点，栈匹配直到最外层闭合标签
  const tagStack: string[] = [tagName.name]

  while (i < src.length && tagStack.length > 0) {
    const ch = src[i]

    // 字符串
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipStrLiteral(src, i)
      continue
    }
    // 注释
    if (ch === '/' && src[i + 1] === '/') {
      i = skipLineComment(src, i)
      continue
    }
    if (ch === '/' && src[i + 1] === '*') {
      i = skipBlockComment(src, i)
      continue
    }
    // 表达式容器 { expr }
    if (ch === '{') {
      const end = findMatchingBracket(src, i, '{', '}')
      if (end < 0) return null
      i = end + 1
      continue
    }
    // 闭合标签 </name>
    if (ch === '<' && src[i + 1] === '/') {
      const closeName = readJsxName(src, i + 2)
      if (!closeName) return null
      let j = closeName.end
      while (j < src.length && isWhitespaceChar(src[j])) j++
      if (src[j] !== '>') return null
      const top = tagStack[tagStack.length - 1]
      if (closeName.name !== top) return null
      tagStack.pop()
      i = j + 1
      continue
    }
    // 开始标签 <name
    if (
      ch === '<' &&
      src[i + 1] !== '/' &&
      src[i + 1] !== '!' &&
      src[i + 1] !== '>' &&
      i + 1 < src.length &&
      isIdentifierChar(src[i + 1])
    ) {
      const childName = readJsxName(src, i + 1)
      if (childName) {
        const childAttr = skipJsxAttributes(src, childName.end)
        if (!childAttr) return null
        if (!childAttr.selfClosed) {
          tagStack.push(childName.name)
        }
        i = childAttr.end
        continue
      }
    }
    i++
  }

  if (tagStack.length === 0) {
    return { source: src.slice(start, i), end: i }
  }
  return null
}
