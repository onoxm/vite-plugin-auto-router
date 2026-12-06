import {
  isWhitespaceChar,
  skipBlockComment,
  skipLineComment,
  skipRegexLiteral,
  skipToEndOfStatement
} from '../utils/string-scanner'
import {
  findMatchingBracket,
  readIdentifier,
  readStringLiteral,
  skipSpaces,
  skipString
} from './tokenizer'

export interface ImportInfo {
  source: string
  kind: 'default' | 'named' | 'namespace'
  exported?: string
  /**
   * `import type ...` 与 `import { type X }` 的值空间不存在
   * @description 内联配置搬运时不能把它当运行时 import 复制进生成文件（虚拟模块会被
   *              重写成相对路径），因此单独标记。
   */
  typeOnly?: boolean
}

export interface TopLevelDef {
  name: string
  source: string
  /** 声明体在源码中的绝对起点（`const` / `function` / `type` 关键字） */
  start: number
  /** 声明体在源码中的绝对终点（含尾随分号，若存在） */
  end: number
}

/** 顶层 `export { ... }` 里的一个 specifier 及其源码区间 */
export interface NamedExportSpecifier {
  local: string
  exported: string
  start: number
  end: number
}

/** 顶层 `export { ... }` 语句及其 specifier（transform 剥离用） */
export interface NamedExportBlock {
  /** `export` 关键字起点 */
  start: number
  /** 语句终点（含尾随分号，若存在） */
  end: number
  specifiers: NamedExportSpecifier[]
}

export interface TopLevelScan {
  exportDefaultPos: number
  topLevelVars: Map<string, number>
  imports: Map<string, ImportInfo>
  hasNamedExport: boolean
  topLevelDefs: TopLevelDef[]
  /**
   * 本文件显式导出过的名字（`export const/function/class x` 与 `export { x }`）
   * @description 内联配置只认「同文件的真导出」：`const routeConfig = ...` 不导出时
   *              视为普通同名变量，不当配置。`export { x } from './y'` 也会记进这里，
   *              但内联提取只查本地声明表，因此不会误跟随 re-export。
   */
  exportedNames: Set<string>
  /**
   * 直接导出声明（`export const/let/var/function/class <name>`）的源码区间
   * @description `topLevelDefs` 的 `start` 在 `const` / `function` 关键字上，
   *              不含 `export`；transform 剥离需要整条删除时用这里。
   */
  directExports: Map<string, { start: number; end: number }>
  /** 顶层 `export { ... }` 块（`const x` + `export { x }` 拆分写法用） */
  namedExportBlocks: NamedExportBlock[]
  /**
   * 顶层 import 语句的源码区间
   * @description `*.config.*` 自动迁移时原样复制 import 语句；与 `imports`
   *              （只记绑定信息）互补，这里保留整条语句的起止位置
   */
  importStatements: Array<{ start: number; end: number }>
}

// ============================================================================
// Import 解析辅助函数
// ============================================================================

function readFromSource(
  src: string,
  pos: number,
  cache: Map<number, string | null>
): string | null {
  if (cache.has(pos)) {
    return cache.get(pos)!
  }
  let p = pos
  const fromKw = readIdentifier(src, skipSpaces(src, p))
  if (fromKw && fromKw.name === 'from') {
    p = fromKw.end
  } else {
    const strStart = src.indexOf("'", pos)
    const strStartD = src.indexOf('"', pos)
    const s =
      strStart >= 0 && (strStartD < 0 || strStart < strStartD)
        ? strStart
        : strStartD
    if (s >= 0) {
      const str = readStringLiteral(src, s)
      const result = str ? str.value : null
      cache.set(pos, result)
      return result
    }
    cache.set(pos, null)
    return null
  }
  const strPos = skipSpaces(src, p)
  const str = readStringLiteral(src, strPos)
  const result = str ? str.value : null
  cache.set(pos, result)
  return result
}

function parseNamedImports(
  inside: string,
  fromStr: string | null
): Array<{ name: string; exported?: string; typeOnly?: boolean }> {
  const result: Array<{ name: string; exported?: string; typeOnly?: boolean }> =
    []
  if (!inside) return result

  inside.split(',').forEach(spec => {
    const trimmed = spec.trim()
    if (!trimmed) return
    // `import { type Foo }` / `import { type Foo as Bar }`：类型专用，无运行时绑定
    const typeOnly = /^type\s+/.test(trimmed)
    const body = typeOnly ? trimmed.replace(/^type\s+/, '') : trimmed
    const asIdx = body.indexOf(' as ')
    const name = asIdx >= 0 ? body.slice(0, asIdx).trim() : body
    const alias = asIdx >= 0 ? body.slice(asIdx + 3).trim() : name
    if (alias && fromStr) {
      result.push({ name: alias, exported: name, typeOnly })
    }
  })

  return result
}

/**
 * 记录 `import Default, ...` 形式的 default 名
 * @description 必须在下方的分支判断之前调用：`import Default, { named } from 'x'`
 *              里 `{` 早于 `from`，命名分支会接管整条语句，而它只解析花括号内部；
 *              同理 `import Default, * as ns from 'x'` 由命名空间分支接管。
 *              default 名只能在这里取出，否则整段被丢弃。
 *              只处理「标识符后面紧跟逗号」的形式，`import Default from 'x'` 仍由
 *              default 分支处理（避免重复写入）。
 */
function recordDefaultImport(
  src: string,
  afterImport: number,
  result: TopLevelScan,
  cache: Map<number, string | null>,
  typeOnly = false
): void {
  const ident = readIdentifier(src, afterImport)
  if (!ident || ident.name === 'type') return
  if (src[skipSpaces(src, ident.end)] !== ',') return

  const source = readFromSource(src, ident.end, cache)
  if (source) {
    result.imports.set(ident.name, {
      source,
      kind: 'default',
      // 只在为真时写入：`ImportInfo` 的既有断言按两字段比较，false 会造成多余差异
      ...(typeOnly ? { typeOnly: true } : {})
    })
  }
}

function handleImportStatement(
  src: string,
  pos: number,
  result: TopLevelScan,
  cache: Map<number, string | null>
): number {
  const ident = readIdentifier(src, pos)!
  let afterImport = skipSpaces(src, ident.end)

  // `import type ...`：整条语句只在类型空间生效，运行时会被擦除
  let typeOnly = false
  const typeKw = readIdentifier(src, afterImport)
  if (typeKw && typeKw.name === 'type') {
    const nextPos = skipSpaces(src, typeKw.end)
    const nextIdent = readIdentifier(src, nextPos)
    // `import type from './x'` 的默认导入名恰好叫 type，仍按普通导入处理
    if (!(nextIdent && nextIdent.name === 'from')) {
      typeOnly = true
      afterImport = nextPos
    }
  }

  if (src[afterImport] === '"' || src[afterImport] === "'") {
    const s = readStringLiteral(src, afterImport)
    return s ? s.end : pos + 6
  }

  const braceIdx = src.indexOf('{', afterImport)
  const starIdx = src.indexOf('*', afterImport)
  const fromIdx = src.indexOf('from', afterImport)
  let specifiersEnd = afterImport

  // default 名必须先取：下面的分支只解析花括号 / 星号内部
  recordDefaultImport(src, afterImport, result, cache, typeOnly)

  if (braceIdx >= 0 && (fromIdx < 0 || braceIdx < fromIdx)) {
    const braceEnd = findMatchingBracket(src, braceIdx, '{', '}')
    if (braceEnd >= 0) {
      const inside = src.slice(braceIdx + 1, braceEnd).trim()
      const namedImports = parseNamedImports(
        inside,
        readFromSource(src, braceEnd, cache)
      )
      for (const imp of namedImports) {
        result.imports.set(imp.name, {
          source: readFromSource(src, braceEnd, cache)!,
          kind: 'named',
          exported: imp.exported,
          ...(typeOnly || imp.typeOnly ? { typeOnly: true } : {})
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
        const fromStr = readFromSource(src, nsIdent.end, cache)
        if (fromStr) {
          result.imports.set(nsIdent.name, {
            source: fromStr,
            kind: 'namespace',
            ...(typeOnly ? { typeOnly: true } : {})
          })
        }
        specifiersEnd = nsIdent.end
      }
    }
  } else {
    const defIdent = readIdentifier(src, afterImport)
    if (defIdent && defIdent.name !== 'from' && defIdent.name !== 'type') {
      const fromStr = readFromSource(src, defIdent.end, cache)
      if (fromStr) {
        result.imports.set(defIdent.name, {
          source: fromStr,
          kind: 'default',
          ...(typeOnly ? { typeOnly: true } : {})
        })
      }
      specifiersEnd = defIdent.end
      // `import Default, { named } / * as ns` 不走这里：`{` / `*` 早于 `from` 时
      // 由上面的命名或命名空间分支接管，default 名已在 recordDefaultImport 中取出
    }
  }

  return skipToEndOfStatement(src, specifiersEnd)
}

// ============================================================================
// Export 解析辅助函数
// ============================================================================

function handleExportDefault(
  src: string,
  pos: number,
  result: TopLevelScan
): number {
  const valStart = skipSpaces(src, pos + 14)
  result.exportDefaultPos = valStart

  const ref = readIdentifier(src, valStart)

  if (ref && src[skipSpaces(src, ref.end)] === '(') {
    const parenStart = skipSpaces(src, ref.end)
    const parenEnd = findMatchingBracket(src, parenStart, '(', ')')
    if (parenEnd >= 0) {
      return parenEnd + 1
    }
  }

  const valStartAfterSkip = skipSpaces(src, valStart)
  if (src[valStartAfterSkip] === '{') {
    const braceEnd = findMatchingBracket(src, valStartAfterSkip, '{', '}')
    if (braceEnd >= 0) {
      return braceEnd + 1
    }
  }

  return skipToEndOfStatement(src, valStart)
}

/** 读取 `export { ... }` 内部 specifier 的源码区间（不改动既有判定逻辑） */
function readExportSpecifiers(
  src: string,
  start: number,
  end: number
): NamedExportSpecifier[] {
  const specifiers: NamedExportSpecifier[] = []
  let segmentStart = start

  for (let i = start; i <= end; i++) {
    if (i !== end && src[i] !== ',') continue

    const raw = src.slice(segmentStart, i)
    const leading = raw.length - raw.trimStart().length
    const trimmed = raw.trim()
    const m = trimmed.match(/^(\w+)(?:\s+as\s+(\w+))?$/)
    if (m) {
      const specStart = segmentStart + leading
      specifiers.push({
        local: m[1],
        exported: m[2] ?? m[1],
        start: specStart,
        end: specStart + trimmed.length
      })
    }
    segmentStart = i + 1
  }

  return specifiers
}

function handleExportNamedBlock(
  src: string,
  pos: number,
  result: TopLevelScan
): number {
  const after = skipSpaces(src, pos + 6)
  const braceEnd = findMatchingBracket(src, after, '{', '}')

  if (braceEnd >= 0) {
    const inside = src.slice(after + 1, braceEnd).trim()

    if (/as\s+default\b/.test(inside)) {
      const m = inside.match(/(\w+)\s+as\s+default/)
      if (m) {
        const varPos = result.topLevelVars.get(m[1])
        result.exportDefaultPos = varPos !== undefined ? varPos : braceEnd + 1
      }
    }

    if (/\bdefault\b/.test(inside)) {
      if (result.exportDefaultPos < 0) {
        result.exportDefaultPos = braceEnd + 1
      }
    }

    const parts = inside
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
    const hasNonDefaultExport = parts.some(p => {
      const clean = p.replace(/\s+as\s+/g, ' ')
      return !clean.includes('default')
    })

    for (const part of parts) {
      const m = part.match(/^(\w+)(?:\s+as\s+(\w+))?$/)
      if (!m) continue
      const exported = m[2] ?? m[1]
      if (exported !== 'default') result.exportedNames.add(exported)
    }

    if (hasNonDefaultExport) {
      result.hasNamedExport = true
    }

    result.namedExportBlocks.push({
      start: pos,
      end: src[braceEnd + 1] === ';' ? braceEnd + 2 : braceEnd + 1,
      specifiers: readExportSpecifiers(src, after + 1, braceEnd)
    })
  }

  return braceEnd >= 0 ? braceEnd + 1 : pos + 6
}

function handleExportStatement(
  src: string,
  pos: number,
  result: TopLevelScan,
  lastDefStart: number
): number {
  const after = skipSpaces(src, pos + 6)
  const word2 = readIdentifier(src, after)

  if (word2 && word2.name === 'default') {
    return handleExportDefault(src, pos, result)
  }

  if (src[after] === '{') {
    return handleExportNamedBlock(src, pos, result)
  }

  // `export type` / `export interface`：类型仅在类型侧存在，
  // 不参与 `hasNamedExport` 判定（否则会改变 `*.config.*` 的现有接受条件）
  if (word2 && (word2.name === 'type' || word2.name === 'interface')) {
    const handled = handleTypeDeclaration(src, after, result, lastDefStart)
    return handled ? handled.pos : skipToEndOfStatement(src, after)
  }

  if (
    word2 &&
    (word2.name === 'function' ||
      word2.name === 'const' ||
      word2.name === 'let' ||
      word2.name === 'var' ||
      word2.name === 'class')
  ) {
    result.hasNamedExport = true

    if (word2.name === 'function' || word2.name === 'class') {
      const fnName = readIdentifier(src, skipSpaces(src, word2.end))
      if (fnName) result.exportedNames.add(fnName.name)
      // `after` 是 `function` 关键字本身：定义源码不带 `export` 前缀，
      // 搬进生成文件时是普通声明（内联配置闭包会用到）
      const decl = handleFunctionOrClassDeclaration(src, after, result, after)
      if (fnName) {
        result.directExports.set(fnName.name, { start: pos, end: decl.pos })
      }
      return decl.pos
    }

    const varName = readIdentifier(src, skipSpaces(src, word2.end))
    if (varName) {
      result.exportedNames.add(varName.name)
      // 与 function/class 同理：记录定义供内联配置求闭包
      const decl = handleVariableDeclaration(src, after, result, after)
      result.directExports.set(varName.name, { start: pos, end: decl.pos })
      return decl.pos
    }

    return skipToEndOfStatement(src, pos)
  }

  return pos + 6
}

// ============================================================================
// 变量/函数定义解析辅助函数
// ============================================================================

function skipGenericParameters(src: string, pos: number): number {
  if (src[pos] !== '<') return pos

  let genDepth = 0
  let genPos = pos
  while (genPos < src.length) {
    const ch = src[genPos]
    if (ch === '"' || ch === "'" || ch === '`') {
      const newPos = skipString(src, genPos)
      if (newPos === genPos) break
      genPos = newPos
      continue
    }
    if (ch === '<') {
      genDepth++
      genPos++
      continue
    }
    if (ch === '>') {
      genDepth--
      genPos++
      if (genDepth === 0) {
        return skipSpaces(src, genPos)
      }
      continue
    }
    genPos++
  }

  return pos
}

/** 换行处允许续行的「前置记号」：出现在行尾说明语句尚未写完 */
const CONTINUATION_BEFORE = new Set([
  '=',
  '|',
  '&',
  ':',
  ',',
  '<',
  '(',
  '[',
  '{',
  '.',
  '?'
])

/** 换行处允许续行的「后置记号」：下一行以这些记号开头说明是上一条语句的延续 */
const CONTINUATION_AFTER = new Set(['|', '&', '.', '?', '='])

/**
 * 判断位置 `newlinePos` 处的换行是否属于续行
 * @description 只用于「整条语句有多长」的判断（变量初始化、类型别名），
 *              多行对象字面量 / 联合类型不能在第一个换行处被截断。
 *              取保守判据：上一有效记号是明显未完成的记号，或下一行以运算符开头。
 */
function isContinuationLine(
  src: string,
  newlinePos: number,
  lastSignificant: string
): boolean {
  const nextPos = skipSpaces(src, newlinePos + 1)
  if (nextPos >= src.length) return false
  if (CONTINUATION_AFTER.has(src[nextPos])) return true

  if (lastSignificant === '>') {
    // 行尾是 `=>`：箭头函数的表达式体可以换行
    let i = newlinePos - 1
    while (i >= 0 && (src[i] === ' ' || src[i] === '\t' || src[i] === '\r')) i--
    if (src[i] === '>' && src[i - 1] === '=') return true
  }

  return CONTINUATION_BEFORE.has(lastSignificant)
}

/**
 * 从 `pos` 起扫描到该条语句的结束位置（消费顶层 `;`，或在顶层换行处停下）
 * @description 变量初始化器的边界不再用「箭头函数特判」，而是整体扫描：
 *              括号 / 方括号 / 花括号内的换行不算结束，`satisfies` / `as` 等
 *              后缀因此自然包含在内。字符串、模板、注释与正则按字面量整体跳过。
 * @returns 语句结束后的位置；括号一直未闭合（扫到文件末尾）时返回 -1
 */
export function skipStatementEnd(src: string, pos: number): number {
  let depth = 0
  let lastSignificant = ''
  let i = pos

  while (i < src.length) {
    const ch = src[i]

    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(src, i)
      lastSignificant = 'v'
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
      // 上面已排除 `//` `/*`，这里的 `/` 只可能是正则或除号
      const afterRegex = skipRegexLiteral(src, i)
      if (afterRegex > i) {
        i = afterRegex
        lastSignificant = 'v'
        continue
      }
    }
    if (ch === '(' || ch === '[' || ch === '{') {
      depth++
      lastSignificant = ch
      i++
      continue
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0) return i
      depth--
      lastSignificant = ch
      i++
      continue
    }
    if (depth === 0 && ch === ';') return i + 1
    if (depth === 0 && ch === '\n') {
      if (!isContinuationLine(src, i, lastSignificant)) return i
    }
    if (!isWhitespaceChar(ch)) lastSignificant = ch
    i++
  }

  return depth === 0 ? i : -1
}

/**
 * 在 `const x` 之后定位初始化器的起点：跳过类型标注，返回顶层 `=` 之后的位置
 * @description 支持 `const x: T = ...`、泛型（`Foo<T>`、`<T = string>`）、
 *              函数类型（`(a: string) => void`，其中的 `=>` 不是赋值）。
 *              找不到初始化器时返回 -1，调用方据此跳过整条语句且不污染下一条声明起点。
 */
function findInitializerStart(src: string, pos: number): number {
  let depth = 0
  let angleDepth = 0
  let lastSignificant = ''
  let i = pos

  while (i < src.length) {
    const ch = src[i]

    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(src, i)
      lastSignificant = 'v'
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
    if (ch === '(' || ch === '[' || ch === '{') {
      depth++
      lastSignificant = ch
      i++
      continue
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0) return -1
      depth--
      lastSignificant = ch
      i++
      continue
    }
    if (ch === '<') {
      angleDepth++
      lastSignificant = ch
      i++
      continue
    }
    if (ch === '>' && angleDepth > 0) {
      angleDepth--
      lastSignificant = ch
      i++
      continue
    }
    if (ch === '=') {
      if (src[i + 1] === '>' || src[i + 1] === '=') {
        i += 2
        lastSignificant = 'v'
        continue
      }
      if (depth === 0 && angleDepth === 0) return skipSpaces(src, i + 1)
    }
    if (depth === 0 && angleDepth === 0 && ch === ';') return -1
    if (depth === 0 && angleDepth === 0 && ch === '\n') {
      if (!isContinuationLine(src, i, lastSignificant)) return -1
    }
    if (!isWhitespaceChar(ch)) lastSignificant = ch
    i++
  }

  return -1
}

/**
 * 从 `pos` 起找到声明体（函数体 / 类体）配对的 `}`，返回其后的位置
 * @description 参数、返回类型里的 `()`、`[]`、`{}`、泛型 `<>` 都整体跳过。
 *              返回类型是对象字面量类型（`function f(): { a: string } {}`）时，
 *              花括号后面还会再跟函数体花括号，按「下一个记号仍是 `{`」识别。
 *              配对失败返回 -1 —— 调用方据此把该定义标记为无效，绝不截断后当成定义搬走。
 */
function findDeclarationBodyEnd(src: string, pos: number): number {
  let angleDepth = 0
  let i = pos

  while (i < src.length) {
    const ch = src[i]

    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(src, i)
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
    if (ch === '=' && src[i + 1] === '>') {
      i += 2
      continue
    }
    if (ch === '<') {
      angleDepth++
      i++
      continue
    }
    if (ch === '>' && angleDepth > 0) {
      angleDepth--
      i++
      continue
    }
    if (ch === '(' || ch === '[') {
      const end = findMatchingBracket(src, i, ch, ch === '(' ? ')' : ']')
      if (end < 0) return -1
      i = end + 1
      continue
    }
    if (ch === '{') {
      const end = findMatchingBracket(src, i, '{', '}')
      if (end < 0) return -1
      i = end + 1
      if (angleDepth > 0) continue // 泛型实参里的对象类型
      if (src[skipSpaces(src, i)] === '{') continue // 返回类型是对象字面量类型
      return i
    }
    if (ch === ';' || ch === '\n') return -1
    i++
  }

  return -1
}

function handleVariableDeclaration(
  src: string,
  pos: number,
  result: TopLevelScan,
  lastDefStart: number
): { pos: number; lastDefStart: number } {
  // 调用方已保证此处是 const / let / var，只有 const 需要 5 个字符
  // startsWith 带起始偏移可零拷贝，避免每次 slice(pos) 复制剩余整串
  const keywordLen = src.startsWith('const', pos) ? 5 : 3
  pos = skipSpaces(src, pos + keywordLen)

  const varName = readIdentifier(src, pos)
  if (!varName) {
    // 解构等形态不支持提取，但必须整条跳过，否则残片会被并进下一条声明
    const end = skipStatementEnd(src, pos)
    return { pos: end < 0 ? src.length : end, lastDefStart: -1 }
  }

  const initStart = findInitializerStart(src, varName.end)
  if (initStart < 0) {
    const end = skipStatementEnd(src, skipSpaces(src, varName.end))
    return { pos: end < 0 ? src.length : end, lastDefStart: -1 }
  }

  result.topLevelVars.set(varName.name, initStart)

  const end = skipStatementEnd(src, initStart)
  if (end < 0) {
    // 初始化器无法闭合：不记录定义，避免把半个文件当成一个定义搬走
    return { pos: src.length, lastDefStart: -1 }
  }

  if (lastDefStart >= 0) {
    result.topLevelDefs.push({
      name: varName.name,
      source: src.slice(lastDefStart, end).trim(),
      start: lastDefStart,
      end
    })
  }

  return { pos: end, lastDefStart: -1 }
}

/**
 * 顶层 `type` / `interface` 声明
 * @description 类型侧是内联配置闭包唯一的硬缺口：搬函数时签名引用的类型必须跟着搬。
 *              名字后面不是期望形状时返回 null，由调用方按普通标识符处理。
 */
function handleTypeDeclaration(
  src: string,
  pos: number,
  result: TopLevelScan,
  lastDefStart: number
): { pos: number; lastDefStart: number } | null {
  const isInterface = src.startsWith('interface', pos)
  const keywordLen = isInterface ? 9 : 4
  const nameIdent = readIdentifier(src, skipSpaces(src, pos + keywordLen))
  if (!nameIdent) return null

  const p = skipGenericParameters(src, skipSpaces(src, nameIdent.end))
  if (isInterface) {
    const word = readIdentifier(src, p)
    if (src[p] !== '{' && !(word && word.name === 'extends')) return null
  } else if (src[p] !== '=') {
    return null
  }

  const end = skipStatementEnd(src, p)
  if (end < 0) return { pos: src.length, lastDefStart: -1 }

  if (lastDefStart >= 0) {
    result.topLevelDefs.push({
      name: nameIdent.name,
      source: src.slice(lastDefStart, end).trim(),
      start: lastDefStart,
      end
    })
  }

  return { pos: end, lastDefStart: -1 }
}

function handleFunctionOrClassDeclaration(
  src: string,
  pos: number,
  result: TopLevelScan,
  lastDefStart: number
): { pos: number; lastDefStart: number } {
  const keywordLen = src.startsWith('function', pos) ? 8 : 5
  let p = skipSpaces(src, pos + keywordLen)
  if (src[p] === '*') p = skipSpaces(src, p + 1) // 生成器函数

  const fnName = readIdentifier(src, p)
  if (!fnName) {
    const end = skipStatementEnd(src, p)
    return { pos: end < 0 ? src.length : end, lastDefStart: -1 }
  }

  const bodyEnd = findDeclarationBodyEnd(
    src,
    skipGenericParameters(src, skipSpaces(src, fnName.end))
  )
  if (bodyEnd < 0) {
    // 声明体花括号不配对：标记无效，绝不截断后当成定义搬走
    const end = skipStatementEnd(src, skipSpaces(src, fnName.end))
    return { pos: end < 0 ? src.length : end, lastDefStart: -1 }
  }

  if (lastDefStart >= 0) {
    result.topLevelDefs.push({
      name: fnName.name,
      source: src.slice(lastDefStart, bodyEnd).trim(),
      start: lastDefStart,
      end: bodyEnd
    })
  }

  return { pos: bodyEnd, lastDefStart: -1 }
}

// ============================================================================
// 主扫描函数
// ============================================================================

/**
 * 空的扫描结果
 * @description `TopLevelScan` 形状的**唯一构造点**：`scanTopLevel` 的初始化与
 *              `config-parser` 的「空源码」早退分支原先各写一份字面量，
 *              给该类型加字段时两处都得改（漏一处不会报错，只会静默少一个字段）。
 *              返回类型的显式标注使其自校验：接口加字段后这里会直接编译失败。
 */
export const createEmptyTopLevelScan = (): TopLevelScan => ({
  exportDefaultPos: -1,
  topLevelVars: new Map(),
  imports: new Map(),
  hasNamedExport: false,
  topLevelDefs: [],
  exportedNames: new Set(),
  directExports: new Map(),
  namedExportBlocks: [],
  importStatements: []
})

/**
 * 顶层扫描：识别 import / export / 顶层变量与函数声明
 * @description 字符串、注释（`skipSpaces` 已在每轮开头处理）与正则字面量都要整体跳过。
 *              正则里的 `"` 会被当成字符串定界符，而 `readStringLiteral` 找不到闭合引号时
 *              返回 null，本循环随即 `break` —— 其后的 `export default` 就再也扫不到
 *              （见 `skipRegexLiteral`）。
 */
export function scanTopLevel(src: string): TopLevelScan {
  const result: TopLevelScan = createEmptyTopLevelScan()

  const readFromSourceCache = new Map<number, string | null>()

  let pos = 0
  let lastDefStart = -1

  while (pos < src.length) {
    pos = skipSpaces(src, pos)
    if (pos >= src.length) break

    const ch = src[pos]

    if (lastDefStart < 0) {
      lastDefStart = pos
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      const newPos = skipString(src, pos)
      if (newPos === pos) break
      pos = newPos
      continue
    }

    if (ch === '/') {
      // 上面的 skipSpaces 已排除 `//` `/*`，这里的 `/` 只可能是正则或除号
      const afterRegex = skipRegexLiteral(src, pos)
      if (afterRegex > pos) {
        pos = afterRegex
        continue
      }
    }

    const ident = readIdentifier(src, pos)
    if (!ident) {
      pos++
      continue
    }

    if (ident.name === 'import') {
      const end = handleImportStatement(src, pos, result, readFromSourceCache)
      result.importStatements.push({ start: pos, end })
      pos = end
      lastDefStart = -1
      continue
    }

    if (ident.name === 'export') {
      pos = handleExportStatement(src, pos, result, lastDefStart)
      lastDefStart = -1
      continue
    }

    if (ident.name === 'type' || ident.name === 'interface') {
      const handled = handleTypeDeclaration(src, pos, result, lastDefStart)
      if (handled) {
        pos = handled.pos
        lastDefStart = handled.lastDefStart
      } else {
        pos = ident.end
      }
      continue
    }

    if (
      ident.name === 'const' ||
      ident.name === 'let' ||
      ident.name === 'var'
    ) {
      const resultObj = handleVariableDeclaration(
        src,
        pos,
        result,
        lastDefStart
      )
      pos = resultObj.pos
      lastDefStart = resultObj.lastDefStart
      continue
    }

    if (ident.name === 'function' || ident.name === 'class') {
      const resultObj = handleFunctionOrClassDeclaration(
        src,
        pos,
        result,
        lastDefStart
      )
      pos = resultObj.pos
      lastDefStart = resultObj.lastDefStart
      continue
    }

    pos = ident.end
  }

  return result
}
