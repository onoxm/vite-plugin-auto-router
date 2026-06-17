/**
 * 轻量配置文件解析器（零依赖）
 * @description 手写 tokenizer + 递归下降解析器，精确提取 export default 后的配置对象
 *              支持：纯对象字面量、defineConfig() 包装、函数属性、嵌套对象、数组
 *              不执行用户代码，不依赖 babel
 */

import fs from 'node:fs'

// ============================================================
// 底层：字符级扫描工具
// ============================================================

/**
 * 跳过空白字符和注释（// line comments 、/* block comments *\/）
 * 返回跳过之后的位置
 */
function skipSpaces(src: string, pos: number): number {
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
function readStringLiteral(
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
function readTemplateLiteral(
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
function readNumberLiteral(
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
function readIdentifier(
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
function findMatchingBracket(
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
function readAnyExpression(src: string, pos: number): number {
  let i = pos
  let depth = 0 // 括号 / 对象 / 方括号嵌套总深度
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
      i++
      continue
    }
    // 关闭括号
    if (ch === ')' || ch === '}' || ch === ']') {
      if (depth > 0) {
        depth--
        i++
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

// ============================================================
// 源码捕获：把函数 / 复杂表达式序列化
// ============================================================

/** 函数源码包装标记，与原 babel 版保持一致 */
function wrapSource(src: string): string {
  const trimmed = src.trim()
  // 检测是否是函数形式：包含 function 关键字或 => 箭头函数
  const isFunction =
    /\bfunction\b/.test(trimmed) ||
    /=>/.test(trimmed) ||
    (trimmed.startsWith('async') && trimmed.includes('('))
  if (!isFunction) {
    return `<start>${trimmed}</end>`
  }

  // 检查函数是否有块体（最后一个字符是 } 且存在与之匹配的函数体起始 {）
  const hasBlockBody = detectBlockBody(trimmed)
  if (!hasBlockBody) {
    // 表达式体箭头函数：只需压缩空白，不需要加 ;
    const minified = trimmed.replace(/\s+/g, ' ').trim()
    return `<start>${minified}</end>`
  }

  // 有块体的函数：逐行处理，在语句末尾补充分号
  // 先找到函数体 { ... } 的起始位置，只对**块体内**的行补充分号
  const bodyStart = findBlockBodyStart(trimmed)
  if (bodyStart < 0) {
    // 回退：直接压缩空白
    return `<start>${trimmed.replace(/\s+/g, ' ').trim()}</end>`
  }

  const header = trimmed.substring(0, bodyStart + 1) // 包括 {
  const bodyWithBrace = trimmed.substring(bodyStart + 1)
  const lastClose = bodyWithBrace.lastIndexOf('}')
  if (lastClose < 0) {
    return `<start>${trimmed.replace(/\s+/g, ' ').trim()}</end>`
  }
  const body = bodyWithBrace.substring(0, lastClose)
  const footer = bodyWithBrace.substring(lastClose) // 结尾 }

  // 处理函数体内容
  const bodyLines = body.split('\n')
  const processed: string[] = []
  for (const rawLine of bodyLines) {
    const line = rawLine.trim()
    if (line === '') continue
    // 块内行：不加分号的情况
    if (
      line.endsWith('{') || // 子块开始
      line === '}' || // 块结束
      line.startsWith('}') || // 块结束 + 可能其他
      line.endsWith(';') || // 已有分号
      line.endsWith(',') // 对象属性结尾
    ) {
      processed.push(line)
      continue
    }
    // 普通语句行：补充分号
    processed.push(line + ';')
  }

  const bodyMinified = processed.join(' ').replace(/\s+/g, ' ').trim()
  const headerMinified = header.replace(/\s+/g, ' ').trim()
  const footerMinified = footer.replace(/\s+/g, ' ').trim()
  return `<start>${headerMinified} ${bodyMinified} ${footerMinified}</end>`
}

/** 检测函数源码是否有块体（{ ... } 形式的函数体） */
function detectBlockBody(src: string): boolean {
  const trimmed = src.trim()
  if (!trimmed.endsWith('}')) return false
  // 从后往前找匹配的最外层 {
  let depth = 0
  for (let i = trimmed.length - 1; i >= 0; i--) {
    const ch = trimmed[i]
    if (ch === '}') depth++
    else if (ch === '{') {
      depth--
      if (depth === 0) {
        // 找到了最外层的 {
        // 检查它是否是函数体起始：
        // 1. 前面是 =>（箭头函数块体）
        // 2. 前面是 ) 且源码以 function/async function 开头
        const before = trimmed.substring(0, i).trim()
        if (before.endsWith('=>')) return true
        if (before.endsWith(')')) {
          // 源码整体以 function 或 async function 开头
          if (/^(async\s+)?function\b/.test(trimmed)) return true
          // 或 => (params) { 形式
          if (/=>\s*$/.test(before)) return true
        }
        return false
      }
    }
  }
  return false
}

/** 找到函数体起始 { 的位置 */
function findBlockBodyStart(src: string): number {
  let depth = 0
  for (let i = src.length - 1; i >= 0; i--) {
    const ch = src[i]
    if (ch === '}') depth++
    else if (ch === '{') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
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
function captureFunctionSource(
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

function parseObjectLiteral(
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

function parseArrayLiteral(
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
function parseAnyValue(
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
      if (cap) return { value: wrapSource(cap.source), end: cap.end }
    }
    // 标识符后面跟 => 是箭头函数（如 params => ...）
    pos = skipSpaces(src, ident.end)
    if (src[pos] === '=' && src[pos + 1] === '>') {
      const cap = captureFunctionSource(src, pos - ident.name.length)
      if (cap) return { value: wrapSource(cap.source), end: cap.end }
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
    if (cap) return { value: wrapSource(cap.source), end: cap.end }
  }
  return null
}

// ============================================================
// 顶层：查找 export default 与变量
// ============================================================

/**
 * 顶层扫描状态机
 * 遍历整份源码：
 *   1. 收集所有 `const/let/var name = <init>` 顶层变量（name → init 位置 & 类型）
 *   2. 定位 export default 之后的表达式起点
 *
 * 返回：
 *   - exportDefaultPos: export default 之后 value 的起始位置（-1 表示没找到）
 *   - topLevelVars: 顶层变量 name → init 起始位置
 */
interface ImportInfo {
  source: string
  kind: 'default' | 'named' | 'namespace'
  exported?: string
}

interface TopLevelScan {
  exportDefaultPos: number
  topLevelVars: Map<string, number>
  // 为 export { x as default } 或 export default <ident> 场景存引用名
  exportDefaultRefName: string | null
  imports: Map<string, ImportInfo>
}

function readFromSource(src: string, pos: number): string | null {
  // 从 pos 开始，跳过空白，找 from 关键字，再跳过空白，读字符串字面量
  let p = pos
  const fromKw = readIdentifier(src, skipSpaces(src, p))
  if (fromKw && fromKw.name === 'from') {
    p = fromKw.end
  } else {
    // 没找到 from，向前找（可能是其他格式）
    // 尝试从 pos 开始找下一个字符串字面量（忽略 , } 等）
    const strStart = src.indexOf("'", pos)
    const strStartD = src.indexOf('"', pos)
    const s =
      strStart >= 0 && (strStartD < 0 || strStart < strStartD)
        ? strStart
        : strStartD
    if (s >= 0) {
      const str = readStringLiteral(src, s)
      return str ? str.value : null
    }
    return null
  }
  const strPos = skipSpaces(src, p)
  const str = readStringLiteral(src, strPos)
  return str ? str.value : null
}

function scanTopLevel(src: string): TopLevelScan {
  const result: TopLevelScan = {
    exportDefaultPos: -1,
    topLevelVars: new Map(),
    exportDefaultRefName: null,
    imports: new Map()
  }
  let pos = 0
  while (pos < src.length) {
    pos = skipSpaces(src, pos)
    if (pos >= src.length) break
    const ch = src[pos]

    // 字符串
    if (ch === '"' || ch === "'") {
      const s = readStringLiteral(src, pos)
      if (!s) break
      pos = s.end
      continue
    }
    if (ch === '`') {
      const t = readTemplateLiteral(src, pos)
      if (!t) break
      pos = t.end
      continue
    }

    // 可能是关键字
    const ident = readIdentifier(src, pos)
    if (ident) {
      // --- import ---
      if (ident.name === 'import') {
        const afterImport = skipSpaces(src, ident.end)
        // import 'foo' （纯副作用导入）
        if (src[afterImport] === '"' || src[afterImport] === "'") {
          const s = readStringLiteral(src, afterImport)
          if (s) pos = s.end
          else pos = ident.end
          continue
        }
        // import x from 'foo'
        // import { a, b as c } from 'foo'
        // import * as ns from 'foo'
        // import def, { a } from 'foo'
        const braceIdx = src.indexOf('{', afterImport)
        const starIdx = src.indexOf('*', afterImport)
        const fromIdx = src.indexOf('from', afterImport)
        let specifiersEnd = afterImport
        if (braceIdx >= 0 && (fromIdx < 0 || braceIdx < fromIdx)) {
          const braceEnd = findMatchingBracket(src, braceIdx, '{', '}')
          if (braceEnd >= 0) {
            const inside = src.slice(braceIdx + 1, braceEnd).trim()
            if (inside) {
              inside.split(',').forEach(spec => {
                const trimmed = spec.trim()
                if (!trimmed) return
                const asIdx = trimmed.indexOf(' as ')
                const name =
                  asIdx >= 0 ? trimmed.slice(0, asIdx).trim() : trimmed
                const alias =
                  asIdx >= 0 ? trimmed.slice(asIdx + 3).trim() : name
                const fromStr = readFromSource(src, braceEnd)
                if (alias && fromStr) {
                  result.imports.set(alias, {
                    source: fromStr,
                    kind: 'named',
                    exported: name
                  })
                }
              })
            }
            specifiersEnd = braceEnd + 1
          }
        } else if (starIdx >= 0 && (fromIdx < 0 || starIdx < fromIdx)) {
          const asWordEnd = skipSpaces(src, starIdx + 1)
          const asWord = readIdentifier(src, asWordEnd)
          if (asWord && asWord.name === 'as') {
            const nsIdent = readIdentifier(src, skipSpaces(src, asWord.end))
            if (nsIdent) {
              const fromStr = readFromSource(src, nsIdent.end)
              if (fromStr) {
                result.imports.set(nsIdent.name, {
                  source: fromStr,
                  kind: 'namespace'
                })
              }
              specifiersEnd = nsIdent.end
            }
          }
        } else {
          // import def from 'foo' 或 import def, { a } from 'foo'
          const defIdent = readIdentifier(src, afterImport)
          if (
            defIdent &&
            defIdent.name !== 'from' &&
            defIdent.name !== 'type'
          ) {
            const fromStr = readFromSource(src, defIdent.end)
            if (fromStr) {
              result.imports.set(defIdent.name, {
                source: fromStr,
                kind: 'default'
              })
            }
            specifiersEnd = defIdent.end
            // 可能还有 , { a, b } from 'foo'
            const nextComma = skipSpaces(src, defIdent.end)
            if (src[nextComma] === ',') {
              const afterComma = skipSpaces(src, nextComma + 1)
              if (src[afterComma] === '{') {
                const braceEnd = findMatchingBracket(src, afterComma, '{', '}')
                if (braceEnd >= 0) {
                  const inside = src.slice(afterComma + 1, braceEnd).trim()
                  if (inside) {
                    inside.split(',').forEach(spec => {
                      const trimmed = spec.trim()
                      if (!trimmed) return
                      const asIdx = trimmed.indexOf(' as ')
                      const name =
                        asIdx >= 0 ? trimmed.slice(0, asIdx).trim() : trimmed
                      const alias =
                        asIdx >= 0 ? trimmed.slice(asIdx + 3).trim() : name
                      const fromStr2 = readFromSource(src, braceEnd)
                      if (alias && fromStr2) {
                        result.imports.set(alias, {
                          source: fromStr2,
                          kind: 'named',
                          exported: name
                        })
                      }
                    })
                  }
                  specifiersEnd = braceEnd + 1
                }
              }
            }
          }
        }
        pos = specifiersEnd
        // 跳过剩余到行尾
        while (pos < src.length && src[pos] !== '\n' && src[pos] !== ';') pos++
        if (src[pos] === ';') pos++
        continue
      }
      // --- export default ---
      if (ident.name === 'export') {
        const after = skipSpaces(src, ident.end)
        const word2 = readIdentifier(src, after)
        if (word2 && word2.name === 'default') {
          // export default <value>
          const valStart = skipSpaces(src, word2.end)
          result.exportDefaultPos = valStart
          // 如果后面跟的是标识符（export default foo），记录引用名
          const ref = readIdentifier(src, valStart)
          if (ref) {
            // 检查是否为 function/class 关键字（那是声明，不是引用）
            if (ref.name !== 'function' && ref.name !== 'class') {
              result.exportDefaultRefName = ref.name
            }
          }
          pos = valStart
          // 不再继续扫描——找到 export default 就够了
          break
        }
        // export { ... }
        if (src[after] === '{') {
          const braceEnd = findMatchingBracket(src, after, '{', '}')
          if (braceEnd >= 0) {
            const inside = src.slice(after + 1, braceEnd).trim()
            // 查找 x as default
            if (/as\s+default\b/.test(inside)) {
              const m = inside.match(/(\w+)\s+as\s+default/)
              if (m) {
                result.exportDefaultRefName = m[1]
                result.exportDefaultPos = braceEnd + 1
                break
              }
            }
            // ...default
            if (/\bdefault\b/.test(inside)) {
              result.exportDefaultPos = braceEnd + 1
              break
            }
          }
          pos = braceEnd >= 0 ? braceEnd + 1 : ident.end
          continue
        }
        pos = ident.end
        continue
      }
      // --- const / let / var ---
      if (
        ident.name === 'const' ||
        ident.name === 'let' ||
        ident.name === 'var'
      ) {
        pos = skipSpaces(src, ident.end)
        const varName = readIdentifier(src, pos)
        if (varName) {
          pos = skipSpaces(src, varName.end)
          if (src[pos] === '=') {
            pos = skipSpaces(src, pos + 1)
            result.topLevelVars.set(varName.name, pos)
            // 跳过整行到行尾或分号（足够粗）
            while (pos < src.length && src[pos] !== ';' && src[pos] !== '\n')
              pos++
            continue
          }
        }
        pos = ident.end
        continue
      }
      // 普通标识符：跳过
      pos = ident.end
      continue
    }

    // 其他字符：跳过
    pos++
  }
  return result
}

// ============================================================
// 核心：解析配置对象
// ============================================================

function parseConfigContentInternal(
  src: string
): Record<string, unknown> | null {
  if (!src || !src.trim()) return null
  const scan = scanTopLevel(src)
  if (scan.exportDefaultPos < 0) return null
  let pos = scan.exportDefaultPos

  // --- 场景 A：export default { ... } ---
  pos = skipSpaces(src, pos)
  if (src[pos] === '{') {
    const obj = parseObjectLiteral(src, pos)
    if (obj) return obj.value
  }

  // --- 场景 B：export default <标识符> ---
  //   B-1: 直接是一个标识符 → 查顶层变量
  //   B-2: 标识符 + ( → 是函数调用，如 defineConfig({...})
  pos = skipSpaces(src, pos)
  const ident = readIdentifier(src, pos)
  if (ident) {
    // 先看是不是函数调用
    const afterIdent = skipSpaces(src, ident.end)
    if (src[afterIdent] === '(') {
      // 扫描 ( ... ) 内部，找第一个 { ... } 对象
      const argStart = skipSpaces(src, afterIdent + 1)
      if (src[argStart] === '{') {
        const obj = parseObjectLiteral(src, argStart)
        if (obj) return obj.value
      }
      // 参数是另一个标识符：defineConfig(base)
      const argIdent = readIdentifier(src, argStart)
      if (argIdent) {
        const varPos = scan.topLevelVars.get(argIdent.name)
        if (varPos !== undefined) {
          const objAtVar = parseAnyValue(src, varPos)
          if (
            objAtVar &&
            typeof objAtVar.value === 'object' &&
            objAtVar.value !== null
          ) {
            // 如果变量 init 是对象字面量，直接用；如果是包装字符串（call expression）
            // 尝试再解析一遍（如 const config = defineConfig({...})）
            if (Array.isArray(objAtVar.value)) {
              // 数组不是配置对象
              return null
            }
            // 如果 value 已经是普通对象（不是 <start>...<end>），直接用
            const allSimple = Object.entries(objAtVar.value).every(
              ([k, v]) =>
                typeof v !== 'string' || !v.startsWith('<start>') || k === ''
            )
            // 简单的情况：直接就是对象字面量
            if (allSimple || Object.keys(objAtVar.value).length > 0) {
              return objAtVar.value as Record<string, unknown>
            }
          }
          // 如果变量 init 被序列化为 <start>defineConfig({...})</end>
          // 那么去源码里找 { ... } 部分手动解析
          const initStart = varPos
          const initIdent = readIdentifier(src, initStart)
          if (initIdent) {
            const after = skipSpaces(src, initIdent.end)
            if (src[after] === '(') {
              const innerArg = skipSpaces(src, after + 1)
              if (src[innerArg] === '{') {
                const obj = parseObjectLiteral(src, innerArg)
                if (obj) return obj.value
              }
            }
          }
        }
      }
      return null
    }
    // 纯标识符引用 → 查顶层变量
    const varPos = scan.topLevelVars.get(ident.name)
    if (varPos !== undefined) {
      const obj = parseAnyValue(src, varPos)
      if (
        obj &&
        typeof obj.value === 'object' &&
        obj.value !== null &&
        !Array.isArray(obj.value)
      ) {
        return obj.value as Record<string, unknown>
      }
      // 如果变量 init 也是 call expression（如 const config = defineConfig({...})）
      const initIdent = readIdentifier(src, varPos)
      if (initIdent) {
        const after = skipSpaces(src, initIdent.end)
        if (src[after] === '(') {
          const innerArg = skipSpaces(src, after + 1)
          if (src[innerArg] === '{') {
            const obj2 = parseObjectLiteral(src, innerArg)
            if (obj2) return obj2.value
          }
        }
      }
    }
    if (scan.exportDefaultRefName) {
      const varPos2 = scan.topLevelVars.get(scan.exportDefaultRefName)
      if (varPos2 !== undefined) {
        const obj = parseAnyValue(src, varPos2)
        if (
          obj &&
          typeof obj.value === 'object' &&
          obj.value !== null &&
          !Array.isArray(obj.value)
        ) {
          return obj.value as Record<string, unknown>
        }
      }
    }
    return null
  }

  // --- 场景 C：export default () => ({ ... }) （箭头函数导出）---
  pos = skipSpaces(src, scan.exportDefaultPos)
  const fnCap = captureFunctionSource(src, pos)
  if (fnCap) {
    // 在函数源码里找 return {...} 或直接 ({...})
    const fnSrc = fnCap.source
    const retIdx = fnSrc.indexOf('return')
    if (retIdx >= 0) {
      const afterReturn = skipSpaces(fnSrc, retIdx + 6)
      if (fnSrc[afterReturn] === '{') {
        const obj = parseObjectLiteral(fnSrc, afterReturn)
        if (obj) return obj.value
      }
      if (fnSrc[afterReturn] === '(') {
        const inner = skipSpaces(fnSrc, afterReturn + 1)
        if (fnSrc[inner] === '{') {
          const obj = parseObjectLiteral(fnSrc, inner)
          if (obj) return obj.value
        }
      }
    }
    // () => ({...}) 形式
    let p = fnSrc.indexOf('=>')
    if (p >= 0) {
      p = skipSpaces(fnSrc, p + 2)
      if (fnSrc[p] === '(') {
        const inner = skipSpaces(fnSrc, p + 1)
        if (fnSrc[inner] === '{') {
          const obj = parseObjectLiteral(fnSrc, inner)
          if (obj) return obj.value
        }
      }
      if (fnSrc[p] === '{') {
        const obj = parseObjectLiteral(fnSrc, p)
        if (obj) return obj.value
      }
    }
  }

  return null
}

// ============================================================
// 公开 API
// ============================================================

/**
 * 基于字符串内容判断是否包含 export default
 * 精确跳过注释和字符串中的虚假匹配
 */
export function hasDefaultExportInContent(content: string): boolean {
  if (!content || !content.trim()) return false
  const scan = scanTopLevel(content)
  return scan.exportDefaultPos >= 0
}

/**
 * 基于文件路径判断是否包含 export default
 */
export function hasDefaultExportByAST(filePath: string): boolean {
  try {
    if (!fs.existsSync(filePath)) return false
    const content = fs.readFileSync(filePath, 'utf-8')
    return hasDefaultExportInContent(content)
  } catch {
    return false
  }
}

/**
 * 从源代码字符串解析配置对象
 * 返回 null 表示无法解析（调用方应回退到其他方法）
 */
export function parseConfigContent(
  content: string,
  _filePath?: string
): Record<string, unknown> | null {
  try {
    const result = parseConfigContentInternal(content)
    if (result) {
      const imports = scanForImports(content)
      if (imports.size > 0) {
        const importArray: Array<{
          name: string
          source: string
          kind: 'default' | 'named' | 'namespace'
          exported?: string
        }> = []
        for (const [name, info] of imports) {
          importArray.push({ name, ...info })
        }
        Object.defineProperty(result, '_imports', {
          value: importArray,
          enumerable: false,
          configurable: true,
          writable: true
        })
      }
    }
    return result
  } catch {
    return null
  }
}

function scanForImports(src: string): Map<string, ImportInfo> {
  const scan = scanTopLevel(src)
  return scan.imports
}

/**
 * 从文件解析配置对象
 */
export function parseConfigFile(
  filePath: string
): Record<string, unknown> | null {
  try {
    if (!fs.existsSync(filePath)) return null
    const content = fs.readFileSync(filePath, 'utf-8')
    return parseConfigContent(content, filePath)
  } catch {
    return null
  }
}

/**
 * 便捷函数：从源代码字符串解析对象字面量
 * 直接解析 "({ name: 'home' })" 或 "{ name: 'home' }" 这种表达式形式
 */
export function parseObjectExpression(
  src: string
): Record<string, unknown> | null {
  try {
    const trimmed = src.trim()
    if (!trimmed) return null
    // 允许：({...}) 或 {...}
    let startPos = 0
    if (trimmed[0] === '(') startPos = skipSpaces(trimmed, 1)
    if (trimmed[startPos] === '{') {
      const obj = parseObjectLiteral(trimmed, startPos)
      if (obj) return obj.value
    }
    return null
  } catch {
    return null
  }
}
