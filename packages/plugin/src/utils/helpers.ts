import fs from 'node:fs'
import path from 'node:path'
import {
  findMatchingBracket,
  hasDefaultExportByAST,
  parseConfigFile,
  readIdentifier,
  readStringLiteral,
  readTemplateLiteral,
  skipSpaces
} from './ast-parser'
import { isCodeFragment } from './code-fragment'

const PATH_SEPARATOR_REGEX = /[/\\]/
const NON_ALPHANUMERIC_REGEX = /[^a-zA-Z0-9]/g
const LEADING_DIGIT_REGEX = /^(\d)/
const DEFAULT_EXPORT_REGEX = /export\s+default\s+[\w(\[\]\{\})]+/

export const extractIdentifier = (pattern: string): string => {
  if (typeof pattern !== 'string' || pattern === '') {
    return '.config.'
  }
  const afterStar = pattern.match(/\*\*\/\*\.(.*)$/)?.[1]
  if (!afterStar) return '.config.'
  let identifier: string
  const braceIndex = afterStar.indexOf('{')
  if (braceIndex !== -1) {
    identifier = afterStar.slice(0, braceIndex).replace(/\.$/, '')
  } else {
    const lastDotIndex = afterStar.lastIndexOf('.')
    identifier =
      lastDotIndex !== -1 ? afterStar.slice(0, lastDotIndex) : afterStar
  }
  if (!identifier) return '.config.'
  return `.${identifier}.`
}

const ROUTER_FILE_MAP: Record<'react' | 'vue', Record<'ts' | 'js', string>> = {
  react: {
    ts: 'src/router/autoRouter.tsx',
    js: 'src/router/autoRouter.jsx'
  },
  vue: {
    ts: 'src/router/autoRouter.ts',
    js: 'src/router/autoRouter.js'
  }
}

const capitalize = (str: string): string => {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase()
}

const cleanPathPart = (part: string): string => {
  return part
    .replace(NON_ALPHANUMERIC_REGEX, '_')
    .replace(LEADING_DIGIT_REGEX, '_$1')
}

export function generateComponentName(filePath: string): string {
  const extname = path.extname(filePath)
  const basename = path.basename(filePath, extname)
  const dirname = path.dirname(filePath)

  const parts = dirname.split(PATH_SEPARATOR_REGEX).filter(Boolean)

  if (basename !== 'index' && basename !== 'Index') {
    parts.push(basename)
  }

  const componentName = parts
    .map(part => {
      const cleaned = cleanPathPart(part)
      return cleaned.split('_').map(capitalize).join('')
    })
    .join('')

  return componentName || 'Component'
}

export const generateUniqueComponentName = (
  baseName: string,
  componentNames: Set<string>
): string => {
  if (!componentNames.has(baseName)) {
    componentNames.add(baseName)
    return baseName
  }

  let counter = 1
  while (componentNames.has(`${baseName}_${counter}`)) {
    counter++
  }
  return `${baseName}_${counter}`
}

export function hasDefaultExport(filePath: string): boolean {
  try {
    if (!fs.existsSync(filePath)) {
      console.warn(`[ono-auto-router] File not found: ${filePath}`)
      return false
    }

    // 1. 优先使用 AST 解析（精确，忽略注释和字符串中的匹配）
    if (hasDefaultExportByAST(filePath)) return true

    // 2. 回退到正则（简单场景兜底）
    const content = fs.readFileSync(filePath, 'utf-8')
    return DEFAULT_EXPORT_REGEX.test(content)
  } catch (error) {
    console.error(`[ono-auto-router] Read error:`, error)
    return false
  }
}

export function getDefaultExportContent(filePath: string) {
  try {
    // 1. 优先使用 AST 解析（支持多行、defineConfig、函数属性等复杂场景）
    const astResult = parseConfigFile(filePath)
    if (astResult && Object.keys(astResult).length > 0) {
      return astResult
    }

    // 2. 回退到正则 + new Function（简单场景兜底）
    const content = fs.readFileSync(filePath, 'utf-8')

    const match = content.match(/export\s+default\s+([\s\S]*?)(?=\n\w|$)/)

    if (!match) {
      console.warn(`[ono-auto-router] No export default found in: ${filePath}`)
      return null
    }

    const defaultExportContent = match[1].trim().replace(/;+$/, '')

    try {
      if (defaultExportContent.startsWith('{')) {
        const getObject = new Function(`return ${defaultExportContent}`)
        return getObject()
      } else if (defaultExportContent.includes('defineConfig(')) {
        const configMatch = defaultExportContent.match(
          /defineConfig\(([\s\S]*)\)$/
        )
        if (configMatch) {
          const getConfig = new Function(`return ${configMatch[1]}`)
          return getConfig()
        }
      }

      return null
    } catch (parseError) {
      console.error(
        `[ono-auto-router] Error parsing export default content:`,
        parseError
      )
      return null
    }
  } catch (error) {
    console.error(`[ono-auto-router] Error reading file:`, error)
    return null
  }
}

function convertFunctionToArrow(str: string): string {
  let index = skipSpaces(str, 0)

  let hasAsync = false
  const ident = readIdentifier(str, index)
  if (ident && ident.name === 'async') {
    hasAsync = true
    index = skipSpaces(str, ident.end)
  }

  // 如果已经是箭头函数形式： (...) => ...
  if (index < str.length && str[index] === '(') {
    const parenEnd = findMatchingBracket(str, index, '(', ')')
    if (parenEnd >= 0) {
      const afterArrow = skipSpaces(str, parenEnd + 1)
      if (str[afterArrow] === '=' && str[afterArrow + 1] === '>') {
        return str
      }
    }
  }

  // 查找 params
  const firstParen = str.indexOf('(')
  if (firstParen === -1) return str

  const lastParen = findMatchingBracket(str, firstParen, '(', ')')
  if (lastParen < 0) return str

  const params = str.slice(firstParen, lastParen + 1)
  const body = str.slice(lastParen + 1)

  return (hasAsync ? 'async ' : '') + params + ' => ' + body
}

/**
 * 将多行函数源码压缩为单行并在块体内的语句末尾补充分号
 * 例如：
 *   async function () {
 *     const abc = () => { myAction() }
 *     return abc()
 *   }
 * 变成：
 *   async function () { const abc = () => { myAction(); }; return abc(); }
 *
 * 对于表达式体箭头函数（如 `async ({ p }) => await { p }`），仅压缩空白，不补充分号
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

  // Step 1: 将 body 压缩成单行（去除多余空白）
  const joined = body
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()

  // Step 2: 使用 tokenizer 工具扫描 body，在合适位置插入分号
  const bodyMinified = insertSemicolonsInBody(joined)

  const headerMinified = header.replace(/\s+/g, ' ').trim()
  const footerMinified = footer.replace(/\s+/g, ' ').trim()
  const bodyNormalized = bodyMinified.trim()
  if (bodyNormalized === '') {
    return `${headerMinified}${footerMinified}`
  }
  return `${headerMinified} ${bodyNormalized} ${footerMinified}`
}

/**
 * 找到函数块 { ... } 的起始和结束位置
 * 返回 null 表示不是块体形式
 */
function findFunctionBlock(
  src: string
): { braceStart: number; braceEnd: number } | null {
  const trimmed = src.trim()
  if (!trimmed.endsWith('}')) return null

  // 从后向前扫描，跳过字符串/注释，匹配括号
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

/**
 * 语句起始关键字集合
 */
const STMT_START_KEYWORDS = new Set([
  'return',
  'const',
  'let',
  'var',
  'if',
  'for',
  'while',
  'switch',
  'try',
  'throw',
  'function',
  'class',
  'new',
  'async',
  'await',
  'yield',
  'do',
  'break',
  'continue',
  'debugger',
  'export',
  'import',
  'typeof',
  'void',
  'delete',
  'instanceof',
  'case'
])

/**
 * 对已合并成单行的函数体进行逐字符扫描，在合适位置插入分号
 * 核心思路：默认逐字符复制 → 字符串/括号用 tokenizer 工具精确定位 → 边界判断
 */
function insertSemicolonsInBody(body: string): string {
  if (!body || !body.trim()) return body

  let result = ''
  const stack: Array<'obj' | 'fn' | 'ctrl'> = []

  let pos = 0
  while (pos < body.length) {
    const ch = body[pos]

    // —— 字符串字面量（单引号、双引号、反引号）——
    if (ch === '"' || ch === "'" || ch === '`') {
      if (ch === '`') {
        const tpl = readTemplateLiteral(body, pos)
        if (tpl) {
          result += body.substring(pos, tpl.end)
          pos = tpl.end
          continue
        }
      } else {
        const strLit = readStringLiteral(body, pos)
        if (strLit) {
          result += body.substring(pos, strLit.end)
          pos = strLit.end
          continue
        }
      }
    }

    // —— 标识符 / 关键字检测：只判断是否插入分号，不改变字符写入 ——
    if (/[a-zA-Z_$]/.test(ch)) {
      const trimmedResult = result.trim()
      const lastResultChar =
        trimmedResult.length > 0
          ? trimmedResult.charAt(trimmedResult.length - 1)
          : ''
      // 需要语句中断：前面是标识符、数字、字符串、括号、数组等
      const needsStmtBreak =
        trimmedResult.length > 0 && /[a-zA-Z0-9_)\]"'`]/.test(lastResultChar)

      if (needsStmtBreak) {
        // 用 readIdentifier 精确识别当前单词（不改变写入）
        const ident = readIdentifier(body, pos)
        if (ident && STMT_START_KEYWORDS.has(ident.name)) {
          const topIsObj = stack.length > 0 && stack[stack.length - 1] === 'obj'
          if (!topIsObj) {
            // 特殊处理：return / await / yield 后跟 await / yield / new 等不应断开
            // 例如 "return await fetchData()" 不应变成 "return; await fetchData()"
            const words = trimmedResult.split(/\s+/).filter(Boolean)
            const lastWord = words.length > 0 ? words[words.length - 1] : ''
            const isContinuationKeyword =
              /^(return|await|throw|yield|new|typeof|void|delete|instanceof)$/.test(
                lastWord
              )
            if (!isContinuationKeyword) {
              result = result.replace(/\s+$/, '') + '; '
              while (pos < body.length && /\s/.test(body[pos])) {
                pos++
              }
              continue // 当前字符在下一轮处理
            }
          }
        }
      }
    }

    // —— 括号 / 方括号 —— 用 findMatchingBracket 跳过整个内部
    if (ch === '(' || ch === '[') {
      const close = ch === '(' ? ')' : ']'
      const matchIdx = findMatchingBracket(body, pos, ch, close)
      if (matchIdx >= 0) {
        // 对于括号内部内容不插入分号（那是表达式，不是语句序列）
        result += body.substring(pos, matchIdx + 1)
        pos = matchIdx + 1
        continue
      }
    }

    // —— 花括号：判断是对象字面量 / 函数体 / 控制流块 ——
    if (ch === '{') {
      const trimmedBeforeOpen = result.replace(/\s+$/, '')
      const kind = getBlockKind(body, pos, trimmedBeforeOpen)
      stack.push(kind)
      result += ch
      pos++
      continue
    }
    if (ch === '}') {
      const popped = stack.pop()

      // Step 1: } 之前是否需要分号（函数体/控制流内部的语句末尾）
      if (popped === 'fn' || popped === 'ctrl') {
        const trimmedBeforeClose = result.replace(/\s+$/, '')
        const lastCharBefore =
          trimmedBeforeClose.length > 0
            ? trimmedBeforeClose.charAt(trimmedBeforeClose.length - 1)
            : ''
        const needsInnerSemicolon =
          lastCharBefore !== '' &&
          !/[;,{}:([!~+\-*/%^&|=<>?]/.test(lastCharBefore) &&
          !matchesKeywordBeforeBrace(trimmedBeforeClose)

        if (needsInnerSemicolon) {
          result = trimmedBeforeClose + '; '
        }
      }

      result += ch

      // Step 2: } 之后是否需要分号
      if (popped === 'fn' || popped === 'obj') {
        const afterPos = skipSpaces(body, pos + 1)
        if (afterPos < body.length) {
          const nextChar = body[afterPos]
          const rest = body.substring(afterPos)
          const isPunctuation = /^[)\]},;:]/.test(nextChar)
          const isCtrlKeyword = /^(else|catch|finally|while|do)\b/.test(rest)
          const topIsObjAfterPop =
            stack.length > 0 && stack[stack.length - 1] === 'obj'
          const insideObjWithComma = topIsObjAfterPop && /^[,}]/.test(nextChar)

          if (!isPunctuation && !isCtrlKeyword && !insideObjWithComma) {
            result = result.replace(/\s+$/, '') + '; '
            while (pos + 1 < body.length && /\s/.test(body[pos + 1])) {
              pos++
            }
          } else if (
            popped === 'obj' &&
            /^[}]/.test(nextChar) &&
            !topIsObjAfterPop
          ) {
            // 对象字面量后面紧跟另一个 } 且不在对象内部：需要分号
            // 例如: return { data } } catch → return { data }; } catch
            result = result.replace(/\s+$/, '') + '; '
          }
        }
      }
      pos++
      continue
    }

    // —— 其他字符 ——
    result += ch
    pos++
  }

  // 收尾：确保整体格式正确
  result = result.replace(/\s+/g, ' ').trim()
  if (result.length === 0) return result
  const lastChar = result.charAt(result.length - 1)
  if (/[;,{}]/.test(lastChar)) return result

  // 如果最外层是对象字面量，不追加分号
  const topIsObj = stack.length > 0 && stack[stack.length - 1] === 'obj'
  if (topIsObj) return result

  return (result + ';').trim()
}

/**
 * 判断 } 之前是否是 "return"、"await" 等关键字（这种情况不需要补分号）
 * 例如: "function foo() { if(x) return {x: 1} }" 中的 return 后面跟对象字面量
 */
function matchesKeywordBeforeBrace(ctx: string): boolean {
  const lastTwo = ctx.trim().split(/\s+/).slice(-2).join(' ')
  return /^(return|await|throw|yield|new|typeof|void|delete|instanceof|in|of|case)\s*$/.test(
    lastTwo
  )
}

/**
 * 判断一个 { 是对象字面量(obj)、函数体(fn)还是控制流块(ctrl)
 * 用 readIdentifier 分析 body 中 pos 前后的 token
 *
 * 关键修复：从 beforeOpen 末尾往回看时，需要跳过括号对 (xxx)
 * 例如 "if (x) {" 末 token 是 "x"，需要跳过 (x) 才能看到 "if"
 */
function getBlockKind(
  body: string,
  bracePos: number,
  beforeOpen: string
): 'obj' | 'fn' | 'ctrl' {
  if (/=>\s*$/.test(beforeOpen)) return 'fn'
  if (/function\s*\*?\s*(\([^)]*\)\s*)?$/.test(beforeOpen)) return 'fn'

  const trimmedBefore = beforeOpen.trim()
  let seekPos = trimmedBefore.length - 1
  while (seekPos >= 0 && /\s/.test(trimmedBefore[seekPos])) seekPos--

  // 跳过末尾的括号对 (...) / [...]，可以是多层嵌套如 for (x in y)
  let continueSeeking = true
  while (continueSeeking && seekPos >= 0) {
    const ch = trimmedBefore[seekPos]
    if (ch === ')' || ch === ']') {
      const openChar = ch === ')' ? '(' : '['
      let depth = 1
      seekPos--
      while (seekPos >= 0 && depth > 0) {
        if (trimmedBefore[seekPos] === ch) depth++
        else if (trimmedBefore[seekPos] === openChar) depth--
        seekPos--
      }
      while (seekPos >= 0 && /\s/.test(trimmedBefore[seekPos])) seekPos--
    } else {
      continueSeeking = false
    }
  }

  // 提取括号前面的关键字
  const keywordEnd = seekPos + 1
  while (seekPos >= 0 && /[a-zA-Z0-9_$]/.test(trimmedBefore[seekPos])) {
    seekPos--
  }
  const keywordStart = seekPos + 1
  const lastKeyword =
    keywordStart < keywordEnd
      ? trimmedBefore.substring(keywordStart, keywordEnd)
      : ''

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
      'class'
    ].includes(lastKeyword)
  ) {
    return 'ctrl'
  }

  if (/[=,[({:]\s*$/.test(beforeOpen)) return 'obj'

  const afterOpen = skipSpaces(body, bracePos + 1)
  if (afterOpen < body.length) {
    const nextIdent = readIdentifier(body, afterOpen)
    if (nextIdent) {
      const afterIdent = skipSpaces(body, nextIdent.end)
      if (body[afterIdent] === ':') return 'obj'
    }
  }

  return 'obj'
}

export const formatFunction = <T extends Record<string, unknown>>(
  filePath: string,
  content: T,
  cachedFunctions: Map<string, string>
): Record<string, unknown> => {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(content)) {
    if (typeof value === 'function') {
      const functionKey = `${filePath}-${key}`
      result[key] = functionKey
      cachedFunctions.set(
        functionKey,
        minifyFunctionSource(convertFunctionToArrow(value.toString()))
      )
    } else if (isCodeFragment(value)) {
      // 来自 ast-parser 的 CodeFragment（函数 / 组件名 / 标识符等）
      const functionKey = `${filePath}-${key}`
      result[key] = functionKey
      cachedFunctions.set(functionKey, minifyFunctionSource(value.source))
    } else {
      result[key] = value
    }
  }
  return result
}

export const hasDuplicateProperty = <T>(
  items: T[],
  propName: keyof T
): boolean => {
  const seen = new Set<T[keyof T]>()
  for (const item of items) {
    const value = item[propName]
    if (seen.has(value)) return true
    seen.add(value)
  }
  return false
}

export const replaceBracketsWithColon = (path: string): string => {
  return path.replace(/\[([^\]]+)\]/g, ':$1')
}

export const useTs = (projectRoot: string) => {
  return fs.existsSync(path.resolve(projectRoot, 'tsconfig.json'))
}

export const formatRoutesFile = (
  framework: 'react' | 'vue',
  projectRoot: string,
  routesFile?: string
) => {
  let resultRoutesFile = routesFile
  if (!resultRoutesFile) {
    resultRoutesFile = path.resolve(
      projectRoot,
      ROUTER_FILE_MAP[framework][useTs(projectRoot) ? 'ts' : 'js']
    )
  } else {
    resultRoutesFile = path.resolve(projectRoot, resultRoutesFile)
  }
  return resultRoutesFile
}
