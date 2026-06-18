// ============================================================
// 底层：字符级扫描工具
// ============================================================

/**
 * 跳过空白字符和注释（// line comments 、/* block comments *\/）
 * 返回跳过之后的位置
 */
export function skipSpaces(src: string, pos: number): number {
  while (pos < src.length) {
    const ch = src[pos]
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      pos++
      continue
    }
    // 行注释
    if (ch === '/' && src[pos + 1] === '/') {
      pos += 2
      while (pos < src.length && src[pos] !== '\n') pos++
      continue
    }
    // 块注释
    if (ch === '/' && src[pos + 1] === '*') {
      pos += 2
      while (
        pos < src.length - 1 &&
        !(src[pos] === '*' && src[pos + 1] === '/')
      )
        pos++
      pos += 2
      continue
    }
    break
  }
  return pos
}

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
  pos++
  let depth = 0 // ${...} 内部的花括号嵌套深度
  while (pos < src.length) {
    const ch = src[pos]
    if (ch === '`' && depth === 0) {
      pos++
      return { source: src.slice(start, pos), end: pos }
    }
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
    pos++
  }
  return null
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
 * 查找匹配的括号位置（不进入字符串/模板/注释）
 * 返回匹配的结束括号的索引（如 { 的匹配 } 的索引）
 * 如果失败返回 -1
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
    if (ch === '"' || ch === "'") {
      const result = readStringLiteral(src, pos)
      if (!result) return -1
      pos = result.end
      continue
    }
    if (ch === '`') {
      // 模板字符串内含 ${} 嵌套
      let tplDepth = 0
      pos++
      while (pos < src.length) {
        const tc = src[pos]
        if (tc === '`' && tplDepth === 0) {
          pos++
          break
        }
        if (tc === '\\' && pos + 1 < src.length) {
          pos += 2
          continue
        }
        if (tc === '$' && src[pos + 1] === '{') {
          tplDepth++
          pos += 2
          continue
        }
        if (tc === '{' && tplDepth > 0) {
          tplDepth++
          pos++
          continue
        }
        if (tc === '}' && tplDepth > 0) {
          tplDepth--
          pos++
          continue
        }
        pos++
      }
      continue
    }
    if (ch === '/' && src[pos + 1] === '/') {
      while (pos < src.length && src[pos] !== '\n') pos++
      continue
    }
    if (ch === '/' && src[pos + 1] === '*') {
      pos += 2
      while (
        pos < src.length - 1 &&
        !(src[pos] === '*' && src[pos + 1] === '/')
      )
        pos++
      pos += 2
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

/**
 * 从 pos 位置读取一个"顶层表达式"到其自然结尾
 * 用于 () => await { ... } 或类似场景，正确处理嵌套对象、数组、括号
 * 终止条件：遇到顶级的逗号 / 分号 / 右花括号（}） 或字符串末尾
 */
export function readAnyExpression(src: string, pos: number): number {
  let i = pos
  let depth = 0 // 括号 / 对象 / 方括号嵌套总深度
  let hasOpened = false // 是否曾经进入过括号（用于区分"初始 depth=0"和"匹配后 depth=0"）
  while (i < src.length) {
    const ch = src[i]
    // 字符串字面量
    if (ch === '"' || ch === "'") {
      const result = readStringLiteral(src, i)
      if (!result) break
      i = result.end
      continue
    }
    // 模板字符串
    if (ch === '`') {
      let tplDepth = 0
      i++
      while (i < src.length) {
        const tc = src[i]
        if (tc === '`' && tplDepth === 0) {
          i++
          break
        }
        if (tc === '\\' && i + 1 < src.length) {
          i += 2
          continue
        }
        if (tc === '$' && src[i + 1] === '{') {
          tplDepth++
          i += 2
          continue
        }
        if (tc === '{' && tplDepth > 0) {
          tplDepth++
          i++
          continue
        }
        if (tc === '}' && tplDepth > 0) {
          tplDepth--
          i++
          continue
        }
        i++
      }
      continue
    }
    // 注释
    if (ch === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++
      continue
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2
      while (i < src.length - 1 && !(src[i] === '*' && src[i + 1] === '/')) i++
      i += 2
      continue
    }
    // 开放括号
    if (ch === '(' || ch === '{' || ch === '[') {
      depth++
      hasOpened = true
      i++
      continue
    }
    // 关闭括号
    if (ch === ')' || ch === '}' || ch === ']') {
      if (depth > 0) {
        depth--
        i++
        // 关键修复：如果曾经进入过括号，现在 depth 回到 0 → 表达式自然结束
        if (hasOpened && depth === 0) return i
        continue
      }
      // depth 为 0 时 } 表示到达外层结尾（比如外层对象结束）
      if (ch === '}') return i
      // 其他右括号在顶层出现直接终止
      return i
    }
    // 顶层逗号 / 分号 / 换行后 } -> 终止
    if (depth === 0) {
      if (ch === ',' || ch === ';') return i
    }
    i++
  }
  return i
}
