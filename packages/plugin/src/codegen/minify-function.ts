import { findMatchingBracket, readIdentifier, skipSpaces } from '../parser'

/**
 * 将 "function () { ... }" / "async function () { ... }" 转换为箭头函数
 * 如果已经是箭头函数形式，则直接返回
 */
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

/**
 * 确保单个泛型参数有尾随逗号，符合 TSX 规范
 * 将 `<T>` 转换为 `<T,>`，避免与 JSX 标签解析冲突
 * - `<T>` → `<T,>`
 * - `<T,>` → 保持不变
 * - `<T, U>` → 保持不变
 * - 字符串内部的内容不修改
 */
function ensureTrailingCommaInSingleGeneric(str: string): string {
  let result = ''
  let i = 0
  let inString: null | string = null
  let inTemplate = false

  while (i < str.length) {
    const ch = str[i]

    // 处理字符串状态
    if (inString) {
      if (ch === '\\' && i + 1 < str.length) {
        result += ch + str[i + 1]
        i += 2
        continue
      }
      if (ch === inString) inString = null
      result += ch
      i++
      continue
    }

    if (inTemplate) {
      if (ch === '\\' && i + 1 < str.length) {
        result += ch + str[i + 1]
        i += 2
        continue
      }
      if (ch === '`') inTemplate = false
      result += ch
      i++
      continue
    }

    if (ch === '"' || ch === "'") {
      inString = ch
      result += ch
      i++
      continue
    }

    if (ch === '`') {
      inTemplate = true
      result += ch
      i++
      continue
    }

    // 检测潜在的泛型定义：<标识符>
    // 条件：
    // 1. 前面的字符不是标识符字符或 `>`（避免匹配比较运算符）
    // 2. `<` 后面紧跟标识符
    // 3. 标识符后面直接是 `>` 或 `>` 前面有空格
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
        // 尝试匹配标识符
        const identStart = i + 1
        let j = identStart
        while (j < str.length && /[A-Za-z0-9_$]/.test(str[j])) j++

        if (j > identStart) {
          // 找到标识符，检查后面是否是 `>`（可能有空格）
          let k = j
          while (k < str.length && (str[k] === ' ' || str[k] === '\t')) k++

          if (k < str.length && str[k] === '>') {
            // 检查这是否是真正的泛型定义：标识符通常以大写开头，或前面是 `=`/`(`
            const identifier = str.substring(identStart, j)
            const looksLikeGeneric =
              /^[A-Z]/.test(identifier) || // 常见泛型命名：T, U, K, V, TKey 等
              identifier.length > 1 // 较长的标识符更可能是泛型

            if (looksLikeGeneric) {
              result += '<' + identifier + ',>'
              i = k + 1
              continue
            }
          }

          // 检查是否是 `<T, U>` 或 `<T,>` 形式（已经有逗号）
          if (k < str.length && str[k] === ',') {
            // 已经有逗号，保持原样
            result += ch
            i++
            continue
          }
        }
      }
    }

    result += ch
    i++
  }

  return result
}

// ============================================================================
// 核心算法：逐行扫描 + 括号嵌套跟踪
// ============================================================================

/**
 * 判断一个 `{` 是对象字面量还是函数/控制流块
 * 通过扫描 openBrace 前面的 token 来判断
 */
function isBlockBeforeContext(context: string): boolean {
  const trimmed = context.trim()
  if (trimmed.length === 0) return false

  if (trimmed.endsWith('=>')) return true
  if (/function\s*\*?\s*(\([^)]*\)\s*)?$/.test(trimmed)) return true

  // 从末尾扫描括号，找到最后一个有效 token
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

  // 读取最后一个关键字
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

// ============================================================================
// 找到函数块
// ============================================================================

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
      if (ch === inString && trimmed[i - 1] !== '\\') inString = null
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
        if (before.endsWith('=>')) {
          const braceEnd = findMatchingBracket(trimmed, i, '{', '}')
          if (braceEnd >= 0) return { braceStart: i, braceEnd }
          return null
        }
        if (before.endsWith(')')) {
          const braceEnd = findMatchingBracket(trimmed, i, '{', '}')
          if (braceEnd >= 0) {
            return { braceStart: i, braceEnd }
          }
        }
        return null
      }
    }
  }
  return null
}

// ============================================================================
// 主压缩函数
// ============================================================================

/**
 * 压缩函数源码：
 * - 将多行函数体压缩为单行
 * - 在函数体和控制流块内的语句之间添加分号
 * - 对象字面量内部不添加分号
 * - 嵌套的箭头函数、控制流块正确处理
 *
 * 规则：
 * - 以 `([{` 结尾的行，不添加分号
 * - 完全在 `<>()[]{}` 内部的行，不添加分号
 * - 对象字面量 `{...}` 内部不添加分号
 * - 其他行（函数体/控制流块中的语句）添加分号
 */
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

/**
 * 处理函数体内容
 * 跟踪状态：
 * - inString: 字符串状态
 * - braceDepth: {} 嵌套深度 (0 表示在最外层函数体层级)
 * - parenDepth: () 嵌套深度
 * - bracketDepth: [] 嵌套深度
 * - objectBraceDepths: 哪些 braceDepth 对应"对象字面量"（不加分号）
 *
 * 对于每一行：
 * 1. 扫描该行，更新括号状态
 * 2. 判断是否需要加分号
 *    - 如果行完全在 ()/[]/<>. 内（parenDepth>0 或 bracketDepth>0 或 行的 braceDepth>0）→ 不加分号
 *    - 如果行在"对象字面量"内 → 不加分号
 *    - 如果行以 `([{` 结尾 → 不加分号
 *    - 其他情况 → 添加分号
 */
function processBody(content: string): string {
  const lines = content.split(/\r?\n/)

  // 全局状态（跨多行的）
  const state = {
    inString: null as null | string,
    braceDepth: 0,
    parenDepth: 0,
    bracketDepth: 0
  }
  // 记录进入对象字面量时的 braceDepth（进入前的 depth+1 就是对象内部）
  const objectDepths = new Set<number>()
  // 记录"当前对象或外部括号内部还有多少行（用于检测是否完全在内部）"
  // 实际上：我们跟踪每个深度的类型，只要深度>0，就检查行是否在对象字面量内

  const processedLines: string[] = []

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue

    // 保存进入行之前的状态（用于判断此行开始时的上下文）
    const prevState = {
      inString: state.inString,
      braceDepth: state.braceDepth,
      parenDepth: state.parenDepth,
      bracketDepth: state.bracketDepth
    }

    // 先计算最后一个字符（很多规则都依赖它）
    const lastChar = getLastNonWhitespace(line, prevState.inString)

    // 先基于进入行前的状态判断是否需要加分号
    let needsSemicolon = true

    // 规则1：如果整行在字符串内部 → 不加分号（保持原样，也不该发生）
    if (prevState.inString) {
      needsSemicolon = false
    }

    // 规则2：如果行开始时就已经在 ()/[] 内部 → 不加分号
    if (prevState.parenDepth > 0 || prevState.bracketDepth > 0) {
      needsSemicolon = false
    }

    // 规则3：如果行在对象字面量内部（且不是 `}` 结尾行）→ 不加分号
    // `}` 结尾行需要特殊分析（因为它可能结束一条语句）
    if (prevState.braceDepth > 0 && lastChar !== '}') {
      if (isInsideObjectLiteral(prevState.braceDepth, objectDepths)) {
        needsSemicolon = false
      }
    }

    // 规则4：如果行以 `([{` 结尾 → 不加分号
    if (lastChar === '(' || lastChar === '[' || lastChar === '{') {
      needsSemicolon = false
    }

    // 规则4b：如果行已经以 `;` 结尾 → 不重复加分号
    if (lastChar === ';') {
      needsSemicolon = false
    }

    // 规则5：如果行以 `,` 结尾（对象属性或数组元素）→ 不加分号
    if (lastChar === ',') {
      needsSemicolon = false
    }

    // 规则6：如果行以 `:` 结尾（可能是对象属性 key）→ 不加分号
    if (lastChar === ':') {
      needsSemicolon = false
    }

    // 规则6b：如果行以 `=` 或 `=>` 结尾 → 不加分号
    if (endsWithAssignment(line, prevState.inString)) {
      needsSemicolon = false
    }

    // 规则7：如果行以 `}` 结尾 → 需要精细判断
    if (lastChar === '}') {
      const curDepth = prevState.braceDepth
      if (curDepth > 0 && objectDepths.has(curDepth)) {
        // 这个 `}` 关闭的是对象字面量
        if (curDepth === 1) {
          // 对象字面量在函数体第一层（如 const x = {...}）→ 结束的是赋值语句 → 加分号
        } else {
          // 对象字面量是嵌套的（如 { a: { b: 1 } }）→ 只是属性值的结束 → 不加分号
          needsSemicolon = false
        }
      } else {
        // 这个 `}` 关闭的是函数/控制流块
        if (curDepth > 1) {
          // 检查父层级：如果父层级是对象字面量，说明这个函数块是作为属性值的（如 { handler: () => { ... } }）→ 不加分号
          if (objectDepths.has(curDepth - 1)) {
            needsSemicolon = false
          }
          // 否则：嵌套函数块 → 加分号（如外层函数体内的内层函数）
        }
        // curDepth = 0 或 curDepth = 1（函数体第一层）→ 加分号
      }
    }

    processedLines.push(line + (needsSemicolon ? ';' : ''))

    // 判断完再扫描更新状态（重要：objectDepths 和 braceDepth 的修改不能影响当前行的判断）
    scanLineForState(line, state, objectDepths, prevState)
  }

  return processedLines.join(' ').replace(/\s+/g, ' ').trim()
}

/**
 * 扫描一行，更新状态，同时检测新打开的 `{` 的类型
 */
function scanLineForState(
  line: string,
  state: {
    inString: null | string
    braceDepth: number
    parenDepth: number
    bracketDepth: number
  },
  objectDepths: Set<number>,
  _prevState: {
    inString: null | string
    braceDepth: number
    parenDepth: number
    bracketDepth: number
  }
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
      // 判断这个 { 是对象字面量还是函数块
      // context: 从当前 processedLines 累积的代码 + line.substring(0, pos)
      // 但我们没有完整累积的代码，做一个简化判断：
      // 简化：根据 prevState 的 braceDepth 和当前上下文来判断
      // 实际上，我们需要知道这个 { 前面的最后 token 是什么
      // 为了简化，重新扫描整行找这个位置
      const beforeContext = getContextBefore(line, pos)
      if (isBlockBeforeContext(beforeContext)) {
        // 函数/控制流块，需要在内部加分号
        // 不加入 objectDepths
      } else {
        // 对象字面量，不加入分号
        objectDepths.add(newDepth)
      }
      state.braceDepth = newDepth
      pos++
      continue
    }

    if (ch === '}') {
      // 退出当前层级，如果这个层级是对象字面量，从 objectDepths 移除
      // 注意：可能有多个相同的 depth（理论上不会），这里简单处理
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

/**
 * 获取某个 { 前面的上下文代码（简化版）
 * 返回从当前行开头到 openBracePos 位置的字符串（考虑字符串状态）
 */
function getContextBefore(line: string, openBracePos: number): string {
  // 简单地取 line.substring(0, openBracePos)，因为单行内的上下文足够判断
  return line.substring(0, openBracePos)
}

/**
 * 判断一行是否以 `=` 或 `=>` 结尾（只看代码部分，忽略字符串内的内容）
 */
function endsWithAssignment(line: string, _inString: null | string): boolean {
  const trimmed = line.trim()
  if (trimmed.length === 0) return false

  // 找到字符串外部的最后一个非空白字符位置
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

  // 检查是否是 `=>`
  if (
    lastCodeChar === '>' &&
    secondLastCodeCharPos >= 0 &&
    trimmed[secondLastCodeCharPos] === '='
  ) {
    return true
  }

  // 检查是否是 `=`（但不是 `=>` 中的 `=`，所以还得确保这个 `=` 后面没有跟着 `>`）
  if (lastCodeChar === '=') {
    return true
  }

  return false
}

/**
 * 判断当前是否在对象字面量内部
 * 逻辑：从最近的 braceDepth（当前层）往回找，看最近的未闭合 { 是否是对象字面量
 */
function isInsideObjectLiteral(
  currentBraceDepth: number,
  objectDepths: Set<number>
): boolean {
  // 如果当前 depth>0，说明在某个 { 内部
  // 从 depth = currentBraceDepth 往 1 找，看有没有这个 depth 被标记为对象字面量
  for (let d = currentBraceDepth; d >= 1; d--) {
    if (objectDepths.has(d)) {
      return true
    }
    // 如果这个 depth 不是对象字面量，就是函数/控制块，那我们"在函数块内部"
    // 函数块内部是可以加分号的，所以遇到非对象的就返回 false
    return false
  }
  return false
}

/**
 * 找到一行的最后一个非空白字符（考虑字符串状态）
 * 简化：不考虑字符串内的特殊字符，只是取 trimmed 的最后一个字符
 */
function getLastNonWhitespace(line: string, _inString: null | string): string {
  const trimmed = line.trim()
  if (trimmed.length === 0) return ''

  // 找到字符串外部的最后一个字符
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
