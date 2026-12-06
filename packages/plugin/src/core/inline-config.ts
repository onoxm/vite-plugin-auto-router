/**
 * 页面内联路由配置（`export const routeConfig = {...}`）的提取器
 * @description 决策与边界见 `docs/roadmap.md`「配置内联」：
 *              - 只读页面文件自身；纯 re-export（`export { routeConfig } from './x'`）不跟随
 *              - 允许「先 import 再绑定到导出名」的独立配置模块（见 `status: 'imported'`）：
 *                生成文件复制 import，由调用方轻量解析模块的构建期字段
 *              - 形状规则与 `*.config.*` 默认导出完全一致（复用 `parseConfigValueAt`）
 *              - 搬运口径是**严格 L2**：只允许字面量、import 绑定（含 spread）与全局自由
 *                标识符；禁止引用本文件顶层 const/let/var/function/class。生成文件只复制
 *                被引用到的 import，不复制任何同文件定义（产物与手写配置表等价）
 *              - 引用检查带绑定识别：对象键、参数 / 局部声明、类型位置都不算引用，
 *                避免这些位置与顶层定义同名时误报
 */
import {
  findMatchingBracket,
  readIdentifier,
  readJsxElement,
  skipSpaces,
  skipStringLiteral
} from '../parser/tokenizer'
import type {
  NamedExportBlock,
  NamedExportSpecifier,
  TopLevelScan
} from '../parser/top-level-scanner'
import { scanTopLevel, skipStatementEnd } from '../parser/top-level-scanner'
import { parseConfigValueAt } from '../parser/config-parser'
import { findVueScriptBlocks } from '../parser/vue-sfc'
import { isIdentifierChar, isValidIdentifier } from '../utils/identifier-char'
import {
  isWhitespaceChar,
  skipBlockComment,
  skipLineComment,
  skipRegexLiteral
} from '../utils/string-scanner'

/** 默认导出名：插件选项传 `true` 时使用 */
export const DEFAULT_ROUTE_CONFIG_NAME = 'routeConfig'

/** 形状不符时的统一提示（与 `*.config.*` 的警告保持同一口径） */
export const ROUTE_CONFIG_SHAPE_HINT =
  'Expected an object literal, defineConfig({...}), or an arrow/function returning an object.'

/** JS 关键字 + 严格模式保留字：不能作为导出名 */
const RESERVED_WORDS = new Set([
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'implements',
  'import',
  'in',
  'instanceof',
  'interface',
  'let',
  'new',
  'null',
  'package',
  'private',
  'protected',
  'public',
  'return',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'var',
  'void',
  'while',
  'with',
  'yield',
  'await'
])

/**
 * 解析插件选项 `routeConfig` 为「要查找的导出名」
 * @param option `undefined` / `false` 关闭；`true` 使用默认名；字符串使用该名
 * @returns 关闭时返回 null
 * @throws 自定义名不是合法标识符 / 为 `default` / 为保留字 / 含空白时抛出
 */
export function resolveRouteConfigExportName(
  option: boolean | string | undefined
): string | null {
  if (option === undefined || option === false) return null
  if (option === true) return DEFAULT_ROUTE_CONFIG_NAME

  if (typeof option !== 'string') {
    throw new Error(
      `Invalid "routeConfig" option: expected boolean or string, got ${typeof option}.`
    )
  }

  const name = option
  if (name.length === 0 || name.trim() !== name) {
    throw new Error(
      `Invalid "routeConfig" option: ${JSON.stringify(name)} must be a non-empty name without surrounding whitespace.`
    )
  }

  const valid = isValidIdentifier(name)
  if (!valid || RESERVED_WORDS.has(name)) {
    throw new Error(
      `Invalid "routeConfig" option: ${JSON.stringify(name)} is not a usable JS identifier. ` +
        `Expected an identifier that is not "default" and not a reserved word.`
    )
  }

  return name
}

export interface InlineConfigImport {
  name: string
  source: string
  kind: 'default' | 'named' | 'namespace'
  exported?: string
}

export interface InlineConfigStripRange {
  start: number
  end: number
}

export interface InlineConfigExtraction {
  value: Record<string, unknown>
  /** 配置值引用到的 import（已经过作用域分析，只含取值位置真正用到的绑定） */
  imports: InlineConfigImport[]
  /**
   * transform 剥离需要删除的源码区间
   * @description 绝对偏移；Vue 已由调用方换算到整个 SFC 文件。没有可剥离内容时为空数组。
   */
  strip: InlineConfigStripRange[]
}

export type InlineConfigResult =
  | { status: 'absent' }
  | { status: 'invalid' }
  /** 引用了本文件顶层定义：严格 L2 下不允许，由调用方报错 */
  | { status: 'topLevelRef'; names: string[] }
  /** 配置值来自独立模块的 import 绑定（页面内先 import 再导出） */
  | {
      status: 'imported'
      /** 页面里的绑定（local name 即 `binding.name`），生成文件按它复制 import */
      binding: InlineConfigImport
      strip: InlineConfigStripRange[]
    }
  | ({ status: 'ok' } & InlineConfigExtraction)

// ============================================================================
// 绑定感知的引用分析（严格 L2）
// ============================================================================

interface RefScope {
  parent: RefScope | null
  vars: Set<string>
}

interface RefState {
  src: string
  i: number
  /** 本文件顶层「值」定义名（不含 type / interface、不含 routeConfig 自身） */
  topLevelNames: Set<string>
  /** 本文件 import 绑定名 */
  importNames: Set<string>
  forbidden: string[]
  forbiddenSet: Set<string>
  usedImports: string[]
  usedImportSet: Set<string>
}

/** 关键字 / 保留字：出现在取值位置也不是「引用」 */
const NON_REF_KEYWORDS = new Set([
  'function',
  'class',
  'const',
  'let',
  'var',
  'return',
  'throw',
  'new',
  'typeof',
  'void',
  'delete',
  'await',
  'yield',
  'async',
  'in',
  'of',
  'instanceof',
  'extends',
  'implements',
  'import',
  'export',
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'default',
  'break',
  'continue',
  'try',
  'catch',
  'finally',
  'debugger',
  'with',
  'true',
  'false',
  'null',
  'undefined',
  'this',
  'super',
  'as',
  'satisfies',
  'keyof',
  'infer',
  'readonly',
  'declare',
  'abstract',
  'public',
  'private',
  'protected',
  'static',
  'get',
  'set',
  'enum',
  'namespace',
  'module',
  'using'
])

/** 参数前的修饰符（构造函数参数属性等） */
const PARAM_MODIFIERS = new Set([
  'public',
  'private',
  'protected',
  'readonly',
  'override'
])

/** 类成员前的修饰符 */
const CLASS_MODIFIERS = new Set([
  'static',
  'public',
  'private',
  'protected',
  'readonly',
  'abstract',
  'override',
  'declare',
  'accessor',
  'async',
  'get',
  'set'
])

/** `{` / 数组元素位置：这些前导记号后的 `{` 是对象字面量而不是语句块 */
const OBJECT_POSITION_PREVIOUS = new Set([
  '',
  '(',
  ',',
  ':',
  '=',
  '[',
  'return',
  'throw',
  'case',
  '?',
  '&',
  '|',
  '!',
  '+',
  '-',
  '*',
  '/',
  '%',
  '...',
  'new'
])

function createScope(parent: RefScope | null): RefScope {
  return { parent, vars: new Set() }
}

function bindName(scope: RefScope, name: string): void {
  scope.vars.add(name)
}

function isBound(scope: RefScope | null, name: string): boolean {
  for (let s = scope; s; s = s.parent) {
    if (s.vars.has(name)) return true
  }
  return false
}

function recordRef(st: RefState, name: string): void {
  if (st.topLevelNames.has(name)) {
    if (!st.forbiddenSet.has(name)) {
      st.forbiddenSet.add(name)
      st.forbidden.push(name)
    }
    return
  }
  if (st.importNames.has(name) && !st.usedImportSet.has(name)) {
    st.usedImportSet.add(name)
    st.usedImports.push(name)
  }
}

/** 跳过 `<...>` 泛型参数 / 泛型实参 */
function skipAngleGroup(src: string, pos: number): number {
  let depth = 0
  let i = pos
  while (i < src.length) {
    const ch = src[i]
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipStringLiteral(src, i)
      continue
    }
    if (ch === '<') {
      depth++
      i++
      continue
    }
    if (ch === '>') {
      depth--
      i++
      if (depth === 0) return i
      continue
    }
    i++
  }
  return pos
}

/**
 * 跳过一段类型文本
 * @param stops 深度为 0 时视为类型结束的字符；`=>` 不会被当成赋值号
 */
function skipTypeRegion(src: string, pos: number, stops: string): number {
  let depth = 0
  let i = pos
  while (i < src.length) {
    const ch = src[i]
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipStringLiteral(src, i)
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
    if (ch === '(' || ch === '[' || ch === '{' || ch === '<') {
      depth++
      i++
      continue
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0) return i
      depth--
      i++
      continue
    }
    if (ch === '>' && depth > 0) {
      depth--
      i++
      continue
    }
    if (depth === 0) {
      if (ch === '=' && src[i + 1] === '>') {
        i += 2
        continue
      }
      if (stops.includes(ch)) return i
    }
    i++
  }
  return i
}

/**
 * 跳过函数返回类型，停在箭头 `=>` 或函数体 `{` 之前
 * @description 对象字面量返回类型（`(): { a: string } { ... }`）后面还会跟函数体花括号，
 *              按「配对花括号后仍是 `{` / `=>`」识别，避免把它当成函数体提前结束
 */
function skipReturnType(src: string, pos: number): number {
  let depth = 0
  let i = pos
  while (i < src.length) {
    const ch = src[i]
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipStringLiteral(src, i)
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
    if (ch === '(' || ch === '[' || ch === '<') {
      depth++
      i++
      continue
    }
    if (ch === ')' || ch === ']') {
      if (depth === 0) return i
      depth--
      i++
      continue
    }
    if (ch === '>' && depth > 0) {
      depth--
      i++
      continue
    }
    if (depth === 0 && ch === '{') {
      const close = findMatchingBracket(src, i, '{', '}')
      if (close < 0) return i
      const after = skipSpaces(src, close + 1)
      if (
        src[after] === '{' ||
        (src[after] === '=' && src[after + 1] === '>')
      ) {
        i = close + 1
        continue
      }
      return i
    }
    if (depth === 0 && ch === '=' && src[i + 1] === '>') return i
    if (depth === 0 && ch === ';') return i
    i++
  }
  return i
}

/** 参数列表 `)` 之后是否紧跟箭头函数的 `=>`；是则返回箭头体起点 */
function findArrowBodyStart(src: string, pos: number): number {
  let i = skipSpaces(src, pos)
  if (src[i] === '=' && src[i + 1] === '>') return i + 2
  if (src[i] === ':') {
    const typeEnd = skipReturnType(src, i + 1)
    i = skipSpaces(src, typeEnd)
    if (src[i] === '=' && src[i + 1] === '>') return i + 2
  }
  return -1
}

/**
 * 解析一个绑定模式（参数 / 解构 / 局部声明）
 * @description 只登记绑定名；默认值里的表达式仍按取值位置扫描（可能引用 import / 顶层定义）
 */
function parsePattern(st: RefState, scope: RefScope): void {
  const src = st.src
  st.i = skipSpaces(src, st.i)
  if (src.startsWith('...', st.i)) {
    st.i += 3
    parsePattern(st, scope)
    return
  }

  const ch = src[st.i]
  if (ch === '{') {
    parseObjectPattern(st, scope)
    return
  }
  if (ch === '[') {
    parseArrayPattern(st, scope)
    return
  }

  const id = readIdentifier(src, st.i)
  if (!id) {
    st.i++
    return
  }
  if (!NON_REF_KEYWORDS.has(id.name)) bindName(scope, id.name)
  st.i = id.end
}

function parseObjectPattern(st: RefState, scope: RefScope): void {
  const src = st.src
  st.i++ // '{'
  while (st.i < src.length) {
    st.i = skipSpaces(src, st.i)
    if (st.i >= src.length) return
    if (src[st.i] === '}') {
      st.i++
      return
    }
    if (src[st.i] === ',') {
      st.i++
      continue
    }
    if (src.startsWith('...', st.i)) {
      st.i += 3
      parsePattern(st, scope)
      continue
    }
    // 计算键：`{ [expr]: target }`，键表达式是取值位置
    if (src[st.i] === '[') {
      st.i++
      scanSeq(st, scope, ']')
      if (src[st.i] === ']') st.i++
      st.i = skipSpaces(src, st.i)
      if (src[st.i] === ':') {
        st.i++
        parsePattern(st, scope)
      }
      continue
    }

    let keyName: string | null = null
    if (src[st.i] === '"' || src[st.i] === "'") {
      st.i = skipStringLiteral(src, st.i)
    } else {
      const id = readIdentifier(src, st.i)
      if (id) {
        keyName = id.name
        st.i = id.end
      } else {
        st.i++
        continue
      }
    }
    st.i = skipSpaces(src, st.i)

    if (src[st.i] === ':') {
      // `{ key: target }`：key 不是绑定
      st.i++
      parsePattern(st, scope)
    } else if (keyName && !NON_REF_KEYWORDS.has(keyName)) {
      // 简写：key 就是绑定名
      bindName(scope, keyName)
    }
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === '=') {
      st.i++
      scanSeq(st, scope, ',}')
    }
  }
}

function parseArrayPattern(st: RefState, scope: RefScope): void {
  const src = st.src
  st.i++ // '['
  while (st.i < src.length) {
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === ']') {
      st.i++
      return
    }
    if (src[st.i] === ',') {
      st.i++
      continue
    }
    const before = st.i
    parsePattern(st, scope)
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === '=') {
      st.i++
      scanSeq(st, scope, ',]')
    }
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === ',') st.i++
    else if (src[st.i] === ']') {
      st.i++
      return
    } else if (st.i === before) st.i++
  }
}

/** 解析参数列表（`st.i` 在 `(` 之后，`close` 为配对的 `)`） */
function parseParams(st: RefState, scope: RefScope, close: number): void {
  const src = st.src
  while (st.i < close) {
    st.i = skipSpaces(src, st.i)
    if (st.i >= close) break
    if (src[st.i] === ',') {
      st.i++
      continue
    }
    const before = st.i
    let mod = readIdentifier(src, st.i)
    while (mod && PARAM_MODIFIERS.has(mod.name)) {
      st.i = skipSpaces(src, mod.end)
      mod = readIdentifier(src, st.i)
    }

    parsePattern(st, scope)
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === '?') st.i++
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === ':') {
      st.i = skipTypeRegion(src, st.i + 1, ',)=')
    }
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === '=') {
      st.i++
      scanSeq(st, scope, ',)')
    }
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === ',') st.i++
    else if (st.i >= close) break
    else if (st.i === before) st.i++
  }
  st.i = close
}

/** `{ ... }` 语句块；块内 `const` / `function` 声明进块级作用域 */
function scanBlock(st: RefState, parent: RefScope): void {
  const src = st.src
  if (src[st.i] !== '{') return
  st.i++
  const scope = createScope(parent)
  while (st.i < src.length) {
    st.i = skipSpaces(src, st.i)
    if (st.i >= src.length) return
    if (src[st.i] === '}') {
      st.i++
      return
    }
    scanSeq(st, scope, '}')
  }
}

/** 模板字面量：文本跳过，`${...}` 插值按代码扫描 */
function scanTemplate(st: RefState, scope: RefScope): void {
  const src = st.src
  st.i++ // '`'
  while (st.i < src.length) {
    const ch = src[st.i]
    if (ch === '\\') {
      st.i += 2
      continue
    }
    if (ch === '`') {
      st.i++
      return
    }
    if (ch === '$' && src[st.i + 1] === '{') {
      st.i += 2
      scanSeq(st, scope, '}')
      if (src[st.i] === '}') st.i++
      continue
    }
    st.i++
  }
}

function scanArray(st: RefState, scope: RefScope): void {
  const src = st.src
  st.i++ // '['
  scanSeq(st, scope, ']')
  if (src[st.i] === ']') st.i++
}

function scanArrowBody(st: RefState, scope: RefScope, stopChars: string): void {
  st.i = skipSpaces(st.src, st.i)
  if (st.src[st.i] === '{') {
    scanBlock(st, scope)
    return
  }
  scanSeq(st, scope, stopChars)
}

/** 箭头 / 方法参数列表：`st.i` 在 `(` */
function scanParamsAndBody(
  st: RefState,
  scope: RefScope,
  afterParams: number,
  stopChars: string
): void {
  const src = st.src
  const open = st.i
  const close = findMatchingBracket(src, open, '(', ')')
  if (close < 0) {
    st.i = src.length
    return
  }
  const fnScope = createScope(scope)
  st.i = open + 1
  parseParams(st, fnScope, close)
  st.i = afterParams
  scanArrowBody(st, fnScope, stopChars)
}

/** 对象方法简写 / 类方法：`st.i` 在 `(` */
function scanMethod(st: RefState, scope: RefScope): void {
  const src = st.src
  const open = st.i
  const close = findMatchingBracket(src, open, '(', ')')
  if (close < 0) {
    st.i = src.length
    return
  }
  const fnScope = createScope(scope)
  st.i = open + 1
  parseParams(st, fnScope, close)
  st.i = skipSpaces(src, close + 1)
  if (src[st.i] === ':') {
    st.i = skipReturnType(src, st.i + 1)
  }
  st.i = skipSpaces(src, st.i)
  if (src[st.i] === '{') scanBlock(st, fnScope)
}

/** 对象字面量：键 / 方法名不是引用；值、计算键、展开、简写属性按引用处理 */
function scanObject(st: RefState, scope: RefScope): void {
  const src = st.src
  st.i++ // '{'
  while (st.i < src.length) {
    st.i = skipSpaces(src, st.i)
    if (st.i >= src.length) return
    const ch = src[st.i]

    if (ch === '}') {
      st.i++
      return
    }
    if (ch === ',') {
      st.i++
      continue
    }
    // 展开：`{ ...base }`，base 是取值引用
    if (src.startsWith('...', st.i)) {
      st.i += 3
      scanSeq(st, scope, ',}')
      continue
    }
    // 生成器方法 `*foo() {}`
    if (ch === '*') {
      st.i++
      continue
    }

    let keyName: string | null = null
    // 计算键：`{ [expr]: value }`
    if (ch === '[') {
      st.i++
      scanSeq(st, scope, ']')
      if (src[st.i] === ']') st.i++
      st.i = skipSpaces(src, st.i)
    } else if (ch === '"' || ch === "'") {
      st.i = skipStringLiteral(src, st.i)
      st.i = skipSpaces(src, st.i)
    } else if (ch >= '0' && ch <= '9') {
      while (st.i < src.length && isIdentifierChar(src[st.i])) st.i++
      st.i = skipSpaces(src, st.i)
    } else {
      const id = readIdentifier(src, st.i)
      if (!id) {
        st.i++
        continue
      }
      keyName = id.name
      st.i = skipSpaces(src, id.end)
      // 访问器 / 异步方法修饰符：`{ async load() {} }` / `{ get x() {} }`
      if (keyName === 'async' || keyName === 'get' || keyName === 'set') {
        const next = readIdentifier(src, st.i)
        if (next) {
          keyName = next.name
          st.i = skipSpaces(src, next.end)
        }
      }
    }

    if (src[st.i] === ':') {
      st.i++
      scanSeq(st, scope, ',}')
      continue
    }
    if (src[st.i] === '(') {
      scanMethod(st, scope)
      continue
    }
    if (src[st.i] === '=') {
      // 对象字面量里的 `=` 不合法，按表达式继续扫描
      st.i++
      scanSeq(st, scope, ',}')
      continue
    }
    // 简写属性：`{ helper }` —— 值是同名绑定
    if (keyName && !NON_REF_KEYWORDS.has(keyName) && !isBound(scope, keyName)) {
      recordRef(st, keyName)
    }
  }
}

function scanVariableDeclaration(st: RefState, scope: RefScope): void {
  const src = st.src
  while (true) {
    st.i = skipSpaces(src, st.i)
    parsePattern(st, scope)
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === ':') {
      st.i = skipTypeRegion(src, st.i + 1, '=,;')
    }
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === '=') {
      st.i++
      scanSeq(st, scope, ',;)]}')
    }
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === ',') {
      st.i++
      continue
    }
    return
  }
}

function scanFunction(st: RefState, scope: RefScope): void {
  const src = st.src
  st.i += 'function'.length
  st.i = skipSpaces(src, st.i)
  if (src[st.i] === '*') {
    st.i++
    st.i = skipSpaces(src, st.i)
  }

  const name = readIdentifier(src, st.i)
  if (name) {
    if (!NON_REF_KEYWORDS.has(name.name)) bindName(scope, name.name)
    st.i = name.end
  }
  st.i = skipSpaces(src, st.i)
  if (src[st.i] === '<') st.i = skipAngleGroup(src, st.i)
  st.i = skipSpaces(src, st.i)
  if (src[st.i] !== '(') return

  const close = findMatchingBracket(src, st.i, '(', ')')
  if (close < 0) {
    st.i = src.length
    return
  }
  const fnScope = createScope(scope)
  const open = st.i
  st.i = open + 1
  parseParams(st, fnScope, close)
  st.i = skipSpaces(src, close + 1)
  if (src[st.i] === ':') st.i = skipReturnType(src, st.i + 1)
  st.i = skipSpaces(src, st.i)
  if (src[st.i] === '{') scanBlock(st, fnScope)
}

function scanClassBody(st: RefState, parent: RefScope): void {
  const src = st.src
  st.i++ // '{'
  const scope = createScope(parent)
  while (st.i < src.length) {
    st.i = skipSpaces(src, st.i)
    if (st.i >= src.length) return
    if (src[st.i] === '}') {
      st.i++
      return
    }
    if (src[st.i] === ';') {
      st.i++
      continue
    }
    // 成员修饰符
    const mod = readIdentifier(src, st.i)
    if (mod && CLASS_MODIFIERS.has(mod.name)) {
      st.i = skipSpaces(src, mod.end)
      if (src[st.i] === '(') {
        // `get()` / `set()` 之类同名方法：按方法处理
        scanMethod(st, scope)
      }
      continue
    }
    if (src[st.i] === '#' || src[st.i] === '*') {
      st.i++
      continue
    }
    // 计算成员名
    if (src[st.i] === '[') {
      const close = findMatchingBracket(src, st.i, '[', ']')
      st.i = close < 0 ? src.length : close + 1
      continue
    }
    // 成员名
    if (src[st.i] === '"' || src[st.i] === "'") {
      st.i = skipStringLiteral(src, st.i)
    } else {
      const id = readIdentifier(src, st.i)
      if (!id) {
        st.i++
        continue
      }
      st.i = id.end
    }
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === '<') {
      st.i = skipAngleGroup(src, st.i)
      st.i = skipSpaces(src, st.i)
    }
    if (src[st.i] === '(') {
      scanMethod(st, scope)
      continue
    }
    if (src[st.i] === ':') {
      st.i = skipTypeRegion(src, st.i + 1, '=;')
    }
    st.i = skipSpaces(src, st.i)
    if (src[st.i] === '=') {
      st.i++
      scanSeq(st, scope, ';}')
    } else if (src[st.i] === '}') {
      st.i++
      return
    }
  }
}

function scanClass(st: RefState, scope: RefScope): void {
  const src = st.src
  st.i += 'class'.length
  st.i = skipSpaces(src, st.i)
  const name = readIdentifier(src, st.i)
  if (name) {
    if (!NON_REF_KEYWORDS.has(name.name)) bindName(scope, name.name)
    st.i = name.end
  }
  st.i = skipSpaces(src, st.i)
  if (src[st.i] === '<') st.i = skipAngleGroup(src, st.i)
  st.i = skipSpaces(src, st.i)

  const ext = readIdentifier(src, st.i)
  if (ext && ext.name === 'extends') {
    st.i = skipSpaces(src, ext.end)
    scanSeq(st, scope, '{')
  }
  st.i = skipSpaces(src, st.i)
  if (src[st.i] === '{') scanClassBody(st, scope)
}

/** JSX：组件标签名（大写 / 成员）与 `{...}` 容器里的表达式算引用 */
function scanJsx(
  st: RefState,
  scope: RefScope,
  start: number,
  end: number
): void {
  const src = st.src
  let i = start
  while (i < end) {
    const ch = src[i]
    if (ch === '"' || ch === "'") {
      i = skipStringLiteral(src, i)
      continue
    }
    if (ch === '{') {
      const close = findMatchingBracket(src, i, '{', '}')
      if (close < 0 || close > end) return
      const sub: RefState = { ...st, i: i + 1 }
      scanSeq(sub, scope, '}')
      i = close + 1
      continue
    }
    if (ch === '<') {
      let j = skipSpaces(src, i + 1)
      // 闭合标签
      if (src[j] === '/') {
        const gt = src.indexOf('>', j)
        i = gt < 0 ? end : gt + 1
        continue
      }
      const id = readIdentifier(src, j)
      if (id) {
        if (
          (/^[A-Z]/.test(id.name) || src[id.end] === '.') &&
          !isBound(scope, id.name)
        ) {
          recordRef(st, id.name)
        }
        i = id.end
        continue
      }
    }
    i++
  }
}

/**
 * 扫描一段表达式源码，登记取值位置的引用
 * @param stopChars 深度为 0 时结束扫描的字符（由调用方的括号层级决定）
 */
function scanSeq(st: RefState, scope: RefScope, stopChars: string): void {
  const src = st.src
  let prev = ''

  while (st.i < src.length) {
    st.i = skipSpaces(src, st.i)
    if (st.i >= src.length) return
    const ch = src[st.i]
    if (stopChars.includes(ch)) return

    if (ch === '"' || ch === "'") {
      st.i = skipStringLiteral(src, st.i)
      prev = 'v'
      continue
    }
    if (ch === '`') {
      scanTemplate(st, scope)
      prev = 'v'
      continue
    }
    if (ch === '/') {
      const afterRegex = skipRegexLiteral(src, st.i)
      if (afterRegex > st.i) {
        st.i = afterRegex
        prev = 'v'
        continue
      }
      st.i++
      prev = '/'
      continue
    }
    if (ch === '(') {
      const close = findMatchingBracket(src, st.i, '(', ')')
      const arrowAt = close < 0 ? -1 : findArrowBodyStart(src, close + 1)
      if (arrowAt >= 0) {
        scanParamsAndBody(st, scope, arrowAt, stopChars)
      } else {
        st.i++
        scanSeq(st, scope, ')')
        if (src[st.i] === ')') st.i++
      }
      prev = 'v'
      continue
    }
    if (ch === '[') {
      scanArray(st, scope)
      prev = 'v'
      continue
    }
    if (ch === '{') {
      if (OBJECT_POSITION_PREVIOUS.has(prev)) scanObject(st, scope)
      else scanBlock(st, scope)
      prev = 'v'
      continue
    }
    if (ch === '<') {
      const jsxStart = st.i
      const jsx = readJsxElement(src, jsxStart)
      if (jsx) {
        scanJsx(st, scope, jsxStart, jsx.end)
        st.i = jsx.end
        prev = 'v'
        continue
      }
      st.i++
      prev = '<'
      continue
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      st.i++
      prev = ch
      continue
    }
    if (src.startsWith('...', st.i)) {
      st.i += 3
      prev = '...'
      continue
    }
    if (ch === '?' && src[st.i + 1] === '.') {
      st.i += 2
      prev = '.'
      continue
    }

    const ident = readIdentifier(src, st.i)
    if (ident) {
      const name = ident.name
      st.i = ident.end
      const after = skipSpaces(src, st.i)

      // 成员访问的属性名不是引用
      if (prev === '.' || prev === '?.') {
        prev = 'v'
        continue
      }

      switch (name) {
        case 'function':
          scanFunction(st, scope)
          prev = 'v'
          continue
        case 'class':
          scanClass(st, scope)
          prev = 'v'
          continue
        case 'const':
        case 'let':
        case 'var':
          scanVariableDeclaration(st, scope)
          prev = 'v'
          continue
        case 'as':
        case 'satisfies':
          st.i = skipTypeRegion(src, after, ',;)]}')
          prev = 'v'
          continue
        case 'catch': {
          let p = skipSpaces(src, after)
          if (src[p] === '(') {
            const close = findMatchingBracket(src, p, '(', ')')
            if (close >= 0) {
              const catchScope = createScope(scope)
              st.i = p + 1
              parsePattern(st, catchScope)
              st.i = skipSpaces(src, close + 1)
              if (src[st.i] === '{') scanBlock(st, catchScope)
              prev = 'v'
              continue
            }
          }
          prev = 'kw'
          continue
        }
        case 'return':
        case 'throw':
        case 'case':
          prev = 'return'
          continue
        case 'try':
        case 'finally':
        case 'else':
        case 'do':
          prev = 'block'
          continue
        default:
          break
      }

      if (NON_REF_KEYWORDS.has(name)) {
        prev = 'kw'
        continue
      }

      // 泛型调用 `foo<T>(...)`：类型实参不是值引用
      if (src[after] === '<') {
        const angleEnd = skipAngleGroup(src, after)
        if (angleEnd > after) {
          const next = skipSpaces(src, angleEnd)
          if (src[next] === '(') {
            if (!isBound(scope, name)) recordRef(st, name)
            st.i = angleEnd
            prev = 'v'
            continue
          }
        }
      }

      // 单参箭头：`x => ...` / `async x => ...`
      if (src[after] === '=' && src[after + 1] === '>') {
        const fnScope = createScope(scope)
        bindName(fnScope, name)
        st.i = after + 2
        scanArrowBody(st, fnScope, stopChars)
        prev = 'v'
        continue
      }

      if (!isBound(scope, name)) recordRef(st, name)
      prev = 'v'
      continue
    }

    if (ch >= '0' && ch <= '9') {
      while (st.i < src.length && isIdentifierChar(src[st.i])) st.i++
      prev = 'v'
      continue
    }

    st.i++
    prev = ch
  }
}

interface RefAnalysisResult {
  forbidden: string[]
  imports: InlineConfigImport[]
}

/**
 * 分析 `routeConfig` 初始化器的引用
 * @param src 初始化器源码（从 `=` 之后到语句结束）
 * @param scan 本文件顶层扫描结果
 * @param exportName 配置导出名（自身不算「被引用的顶层定义」）
 */
function analyzeInlineConfigRefs(
  src: string,
  scan: TopLevelScan,
  exportName: string
): RefAnalysisResult {
  const topLevelNames = new Set<string>()
  for (const def of scan.topLevelDefs) {
    // 类型声明只存在于类型空间，不参与值引用判定
    // （`export type X` 的 def.source 以 `export` 开头，两种前缀都要认）
    if (/^(?:export\s+)?(?:type|interface)\s/.test(def.source)) continue
    topLevelNames.add(def.name)
  }
  topLevelNames.delete(exportName)

  const state: RefState = {
    src,
    i: 0,
    topLevelNames,
    importNames: new Set(scan.imports.keys()),
    forbidden: [],
    forbiddenSet: new Set(),
    usedImports: [],
    usedImportSet: new Set()
  }

  scanSeq(state, createScope(null), '')

  const imports: InlineConfigImport[] = []
  for (const name of state.usedImports) {
    const info = scan.imports.get(name)
    if (!info || info.typeOnly) continue
    imports.push({
      name,
      source: info.source,
      kind: info.kind,
      exported: info.exported
    })
  }

  return { forbidden: state.forbidden, imports }
}

/**
 * 计算 `export { ... }` 中删掉单个 specifier 的区间（连带一个逗号）
 * @description 优先吞掉后面的逗号；没有后置逗号时吞掉前面的，避免留下
 *              `export { , a }` / `export { a, }` 这类非法语法。
 */
function specifierRemovalRange(
  src: string,
  block: NamedExportBlock,
  spec: NamedExportSpecifier
): InlineConfigStripRange {
  let start = spec.start
  let end = spec.end

  let next = end
  while (next < block.end && isWhitespaceChar(src[next])) next++
  if (src[next] === ',') {
    end = next + 1
    while (end < block.end && (src[end] === ' ' || src[end] === '\t')) end++
  } else {
    let prev = start - 1
    while (prev >= block.start && isWhitespaceChar(src[prev])) prev--
    if (src[prev] === ',') {
      start = prev
      while (
        start > block.start &&
        (src[start - 1] === ' ' || src[start - 1] === '\t')
      ) {
        start--
      }
    }
  }

  return { start, end }
}

/** 找到导出名为 `exportName` 的 `export { ... }` specifier（用于剥离与 import 绑定识别） */
function findNamedExportSpecifier(
  scan: TopLevelScan,
  exportName: string
): { block: NamedExportBlock; spec: NamedExportSpecifier } | null {
  for (const block of scan.namedExportBlocks) {
    const spec = block.specifiers.find(item => item.exported === exportName)
    if (spec) return { block, spec }
  }
  return null
}

/** 把扫描到的 import 绑定转成提取器对外的形状；类型专用 import 不能当运行时配置 */
function toInlineImport(
  scan: TopLevelScan,
  localName: string
): InlineConfigImport | null {
  const info = scan.imports.get(localName)
  if (!info || info.typeOnly) return null
  return {
    name: localName,
    source: info.source,
    kind: info.kind,
    ...(info.exported ? { exported: info.exported } : {})
  }
}

/**
 * 识别 `export { routeConfig }` / `export { cfg as routeConfig }` 里的 import 绑定
 * @description 本地必须有真实绑定（`scan.imports`），纯 re-export 不在其中
 */
function resolveNamedExportImport(
  scan: TopLevelScan,
  exportName: string
): InlineConfigImport | null {
  const found = findNamedExportSpecifier(scan, exportName)
  if (!found) return null
  return toInlineImport(scan, found.spec.local)
}

/**
 * 判断初始化表达式是否就是整个 import 绑定
 * @description 允许 `cfg` 与 `cfg satisfies T` / `cfg as T`；`cfg.foo` / `cfg()` 不算
 */
function resolveInitializerImport(
  source: string,
  initPos: number,
  scan: TopLevelScan
): InlineConfigImport | null {
  const ident = readIdentifier(source, initPos)
  if (!ident) return null

  const stmtEnd = skipStatementEnd(source, initPos)
  const tail = source
    .slice(ident.end, stmtEnd < 0 ? source.length : stmtEnd)
    .trim()
  if (tail !== '' && !/^(?:satisfies|as)\b/.test(tail)) return null

  return toInlineImport(scan, ident.name)
}

/**
 * 收集要从页面源码中删除的区间
 * @description 两种写法都要覆盖：
 *              - `export const routeConfig = ...`：删除整条声明
 *              - `const routeConfig = ...` + `export { routeConfig }`：删除声明与 specifier
 *              - 独立模块写法：删除页面的声明 / export specifier，保留 import
 * @returns 区间按源码位置排列；无该导出时返回空数组
 */
function findStripRanges(
  src: string,
  scan: TopLevelScan,
  exportName: string
): InlineConfigStripRange[] {
  const ranges: InlineConfigStripRange[] = []

  const direct = scan.directExports.get(exportName)
  if (direct) {
    ranges.push({ start: direct.start, end: direct.end })
    return ranges
  }

  const def = scan.topLevelDefs.find(item => item.name === exportName)
  if (def) ranges.push({ start: def.start, end: def.end })

  const found = findNamedExportSpecifier(scan, exportName)
  if (found) {
    const { block, spec } = found
    if (block.specifiers.length === 1) {
      ranges.push({ start: block.start, end: block.end })
    } else {
      ranges.push(specifierRemovalRange(src, block, spec))
    }
  }

  return ranges
}

/** 在单段脚本源码里提取；返回 absent 表示本段没有该导出 */
function extractFromScript(
  source: string,
  exportName: string
): InlineConfigResult {
  const scan = scanTopLevel(source)

  const declared =
    scan.topLevelVars.has(exportName) ||
    scan.topLevelDefs.some(def => def.name === exportName)
  // 未导出 → 只是同名局部变量，不算配置；根本没声明 → 本文件没有内联配置
  if (!scan.exportedNames.has(exportName)) {
    return { status: 'absent' }
  }
  // 导出了但不是变量声明：函数 / 类 / 纯 re-export 不可能是配置对象；
  // 唯一例外是 `export { x }` 且 x 是 import 绑定（独立配置模块出口）
  const initPos = scan.topLevelVars.get(exportName)
  if (initPos === undefined) {
    if (declared) return { status: 'invalid' }
    const binding = resolveNamedExportImport(scan, exportName)
    if (binding) {
      return {
        status: 'imported',
        binding,
        strip: findStripRanges(source, scan, exportName)
      }
    }
    return { status: 'absent' }
  }

  const value = parseConfigValueAt(source, initPos, scan)
  if (!value) {
    // `export const routeConfig = cfg`（cfg 来自 import）：整份配置在独立模块里
    const binding = resolveInitializerImport(source, initPos, scan)
    if (binding) {
      return {
        status: 'imported',
        binding,
        strip: findStripRanges(source, scan, exportName)
      }
    }
    return { status: 'invalid' }
  }

  const end = skipStatementEnd(source, initPos)
  const initializer = source.slice(initPos, end < 0 ? source.length : end)
  const analysis = analyzeInlineConfigRefs(initializer, scan, exportName)
  if (analysis.forbidden.length > 0) {
    return { status: 'topLevelRef', names: analysis.forbidden }
  }

  return {
    status: 'ok',
    value,
    imports: analysis.imports,
    strip: findStripRanges(source, scan, exportName)
  }
}

/**
 * 从页面文件源码提取内联配置
 * @param isVue Vue SFC 只在 `<script>` 块内扫描；`<template>` / `<style>` 中的同名文本
 *              不参与词法分析
 * @returns `absent`（没有配置）/ `invalid`（有导出但形状不符）/
 *          `topLevelRef`（引用了本文件顶层定义）/ `ok`
 */
export function extractInlineRouteConfig(
  source: string,
  exportName: string,
  isVue: boolean
): InlineConfigResult {
  if (!source || !source.trim()) return { status: 'absent' }

  if (!isVue) return extractFromScript(source, exportName)

  let sawInvalid = false
  let sawTopLevelRef: { names: string[] } | null = null
  for (const block of findVueScriptBlocks(source)) {
    const result = extractFromScript(block.content, exportName)
    if (result.status === 'ok' || result.status === 'imported') {
      // 剥离区间是相对脚本块内容的；换算到整个 SFC 文件
      return {
        ...result,
        strip: result.strip.map(range => ({
          start: range.start + block.start,
          end: range.end + block.start
        }))
      }
    }
    if (result.status === 'invalid') sawInvalid = true
    if (result.status === 'topLevelRef') {
      sawTopLevelRef = { names: result.names }
    }
  }

  if (sawTopLevelRef) {
    return { status: 'topLevelRef', names: sawTopLevelRef.names }
  }
  return sawInvalid ? { status: 'invalid' } : { status: 'absent' }
}
