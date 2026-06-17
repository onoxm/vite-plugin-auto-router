import fs from 'node:fs'
import path from 'node:path'
import { hasDefaultExportByAST, parseConfigFile } from './ast-parser'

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
  let index = skipWhitespace(str, 0)

  let hasAsync = false
  if (
    index + 5 <= str.length &&
    str.slice(index, index + 5).toLowerCase() === 'async'
  ) {
    hasAsync = true
    index = skipWhitespace(str, index + 5)
  }

  if (index < str.length && str[index] === '(') {
    const parenEnd = findMatchingParen(str, index)
    if (parenEnd !== -1) {
      let afterParenIndex = skipWhitespace(str, parenEnd + 1)
      if (
        afterParenIndex + 1 < str.length &&
        str[afterParenIndex] === '=' &&
        str[afterParenIndex + 1] === '>'
      ) {
        return str
      }
    }
  }

  const firstParen = str.indexOf('(')
  if (firstParen === -1) return str

  const lastParen = findMatchingParen(str, firstParen)
  if (lastParen === -1) return str

  const params = str.slice(firstParen, lastParen + 1)
  const body = str.slice(lastParen + 1)

  return (hasAsync ? 'async ' : '') + params + ' => ' + body
}

function skipWhitespace(str: string, startIndex: number): number {
  while (startIndex < str.length && /\s/.test(str[startIndex])) {
    startIndex++
  }
  return startIndex
}

function findMatchingParen(str: string, startIndex: number): number {
  let parenCount = 0
  let inString = false
  let stringChar = ''

  for (let i = startIndex; i < str.length; i++) {
    const char = str[i]

    if (char === '"' || char === "'" || char === '`') {
      if (!inString) {
        inString = true
        stringChar = char
      } else if (char === stringChar) {
        inString = false
      }
      continue
    }

    if (inString) continue

    if (char === '(') {
      parenCount++
    } else if (char === ')') {
      parenCount--
      if (parenCount === 0) {
        return i
      }
    }
  }

  return -1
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
 *
 * 核心逻辑：
 * - 区分 3 种块类型：对象字面量(obj)、函数体(fn)、控制流块(ctrl)
 * - 对象字面量内部的属性行不加 ;
 * - 表达式型块（对象、函数）闭合后的 } 需要加 ;
 * - 控制流块（if/for/while/switch/try/catch）内部的 } 不加 ;
 */
export const minifyFunctionSource = (src: string): string => {
  const trimmed = src.trim()

  const hasBlockBody = detectFunctionBlockBody(trimmed)
  if (!hasBlockBody) {
    return trimmed.replace(/\s+/g, ' ').trim()
  }

  const bodyStart = findFunctionBlockStart(trimmed)
  if (bodyStart < 0) {
    return trimmed.replace(/\s+/g, ' ').trim()
  }

  const header = trimmed.substring(0, bodyStart + 1)
  const bodyWithBrace = trimmed.substring(bodyStart + 1)
  const lastClose = bodyWithBrace.lastIndexOf('}')
  if (lastClose < 0) {
    return trimmed.replace(/\s+/g, ' ').trim()
  }
  const body = bodyWithBrace.substring(0, lastClose)
  const footer = bodyWithBrace.substring(lastClose)

  // Step 1: split into lines and do initial per-line formatting
  const bodyLines = body.split('\n')
  const processed: string[] = []
  for (let lineIdx = 0; lineIdx < bodyLines.length; lineIdx++) {
    const rawLine = bodyLines[lineIdx]
    const line = rawLine.trim()
    if (line === '') continue
    processed.push(line)
  }

  // Step 2: join lines into a single string (still with proper whitespace)
  const joined = processed.join(' ').replace(/\s+/g, ' ').trim()

  // Step 3: final pass — character-by-character insertion of ;
  // This handles both:
  //   a) nested blocks within a single line
  //   b) blocks that ended at a line boundary (now adjacent in joined string)
  const bodyMinified = insertSemicolonsInBody(joined)

  const headerMinified = header.replace(/\s+/g, ' ').trim()
  const footerMinified = footer.replace(/\s+/g, ' ').trim()
  return `${headerMinified} ${bodyMinified} ${footerMinified}`
}

/**
 * 对已合并成单行的函数体进行逐字符扫描，在合适位置插入分号
 * 输入：已压缩成单行、已去除多余空白的函数体内容
 * （即外层 { } 之间的内容）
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

function insertSemicolonsInBody(body: string): string {
  if (!body || !body.trim()) return body
  let result = ''
  let inString = false
  let stringChar = ''
  const stack: Array<'obj' | 'fn' | 'ctrl'> = []

  for (let i = 0; i < body.length; i++) {
    const ch = body[i]

    if (inString) {
      if (ch === stringChar && body[i - 1] !== '\\') inString = false
      result += ch
      continue
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      inString = true
      stringChar = ch
      result += ch
      continue
    }

    if (ch === '{') {
      const beforeOpen = result.trim()
      const kind = getBlockKind(body, beforeOpen)
      stack.push(kind)
      result += ch
      continue
    } else if (ch === '}') {
      const popped = stack.pop()

      // —— Step 1: 在 } 之前补 ; ——
      // 如果是函数体或对象字面量内部，检查 } 前面是否需要分号
      // 例如: { myAction() }  →  { myAction(); }
      // 但对象字面量内部的 { a: 1 } 不应加 ;
      if (popped === 'fn') {
        const trimmedBeforeClose = result.replace(/\s+$/, '')
        const lastCharBefore =
          trimmedBeforeClose.length > 0
            ? trimmedBeforeClose.charAt(trimmedBeforeClose.length - 1)
            : ''
        const needsInnerSemicolon =
          lastCharBefore !== '' &&
          !/[;,{}:([!~+\-*/%^&|=<>?]/.test(lastCharBefore) &&
          // 排除如 "return {" 这样的情况（关键字后面直接跟 {）
          !/^(return|await|throw|yield|new|typeof|void|delete|instanceof|in|of|case)\s*$/.test(
            trimmedBeforeClose.split(/\s+/).slice(-2).join(' ')
          )
        if (needsInnerSemicolon) {
          result = trimmedBeforeClose + '; '
        }
      }

      result += ch

      // —— Step 2: 在 } 之后补 ; ——
      if (popped === 'fn' || popped === 'obj') {
        let j = i + 1
        while (j < body.length && /\s/.test(body[j])) j++
        const restAfterClose = body.substring(j)

        const atEnd = j >= body.length
        const nextChar = atEnd ? '' : body[j]
        const isPunctuation = /^[)\]},;:]/.test(nextChar)
        const isCtrlKeyword = /^(else|catch|finally|while|do)\b/.test(
          restAfterClose
        )
        const topIsObjAfterPop =
          stack.length > 0 && stack[stack.length - 1] === 'obj'
        const insideObjWithComma = topIsObjAfterPop && /^[,}]/.test(nextChar)

        if (!atEnd && !isPunctuation && !isCtrlKeyword && !insideObjWithComma) {
          result = result.replace(/\s+$/, '') + '; '
          // 跳过 body 中紧随的空格，避免重复添加空格
          while (i + 1 < body.length && /\s/.test(body[i + 1])) {
            i++
          }
        }
      }
      continue
    }

    // —— 语句起始关键字检测：在关键字前插入 ; ——
    if (/[a-zA-Z_]/.test(ch)) {
      const trimmedResult = result.trim()
      const lastResultChar =
        trimmedResult.length > 0
          ? trimmedResult.charAt(trimmedResult.length - 1)
          : ''
      const needsStmtBreak = /[a-zA-Z0-9_)\]]/.test(lastResultChar)

      if (needsStmtBreak) {
        const restFromI = body.substring(i)
        const wordMatch = restFromI.match(/^[a-zA-Z_$][\w$]*/)
        if (wordMatch) {
          const word = wordMatch[0]
          if (STMT_START_KEYWORDS.has(word)) {
            const topIsObj =
              stack.length > 0 && stack[stack.length - 1] === 'obj'
            if (!topIsObj) {
              result = result.replace(/\s+$/, '') + '; '
              while (i + 1 < body.length && /\s/.test(body[i + 1])) {
                i++
              }
            }
          }
        }
      }
    }

    result += ch
  }

  if (result.length === 0) return result
  const lastChar = result.charAt(result.length - 1)
  if (/[;,{}]/.test(lastChar)) {
    return result.replace(/\s+/g, ' ').trim()
  }

  const topIsObj = stack.length > 0 && stack[stack.length - 1] === 'obj'
  if (topIsObj && looksLikeObjectProperty(result)) {
    return result.replace(/\s+/g, ' ').trim()
  }

  return (result.replace(/\s+/g, ' ') + ';').trim()
}

function looksLikeObjectProperty(line: string): boolean {
  if (
    /^(const|let|var|return|if|for|while|function|class|switch|try|throw|new|typeof|yield|void|delete|async|await|export|import|with|do|break|continue|case|default)\b/.test(
      line
    )
  ) {
    return false
  }
  if (line.includes('=>')) return false
  if (line.includes(':')) {
    const colonIdx = line.indexOf(':')
    const beforeColon = line.substring(0, colonIdx).trim()
    if (/^[\w$]+$/.test(beforeColon)) return true
    if (/^["'][\s\S]*["']$/.test(beforeColon)) return true
    if (/^\[.+\]$/.test(beforeColon)) return true
    return false
  }
  const tokens = line.trim().split(/\s+/)
  return tokens.length === 1 && /^[\w$]+$/.test(tokens[0])
}

function getBlockKind(
  fullLine: string,
  beforeOpen: string
): 'obj' | 'fn' | 'ctrl' {
  if (/^}\s*(else|catch|finally|while|do)\b/.test(fullLine)) {
    return 'ctrl'
  }

  const firstKeyword = fullLine.match(/^\s*(if|for|while|switch|try|do)\b/)
  if (firstKeyword) return 'ctrl'

  if (/^\s*(else|catch|finally)\b/.test(fullLine)) return 'ctrl'

  if (/=>\s*$/.test(beforeOpen)) return 'fn'

  if (/function\s*\*?\s*(\([^)]*\)\s*)?$/.test(beforeOpen)) return 'fn'
  if (/^\s*function\b/.test(fullLine)) return 'fn'

  if (/^\s*class\b/.test(fullLine)) return 'ctrl'

  if (/[=,[({:]\s*$/.test(beforeOpen)) {
    return 'obj'
  }

  const ctrlMatch = beforeOpen.match(
    /\b(if|for|while|switch|catch|typeof|instanceof|new|return|yield|void|delete)\b\s*[(\s]/
  )
  if (ctrlMatch) {
    const kw = ctrlMatch[1]
    if (['if', 'for', 'while', 'switch', 'catch'].includes(kw)) return 'ctrl'
    return 'obj'
  }

  return 'obj'
}

function detectFunctionBlockBody(src: string): boolean {
  const trimmed = src.trim()
  if (!trimmed.endsWith('}')) return false
  let depth = 0
  for (let i = trimmed.length - 1; i >= 0; i--) {
    const ch = trimmed[i]
    if (ch === '}') depth++
    else if (ch === '{') {
      depth--
      if (depth === 0) {
        const before = trimmed.substring(0, i).trim()
        if (before.endsWith('=>')) return true
        if (before.endsWith(')')) {
          if (/^(async\s+)?function\b/.test(trimmed)) return true
          if (/=>\s*$/.test(before)) return true
        }
        return false
      }
    }
  }
  return false
}

function findFunctionBlockStart(src: string): number {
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
        `<start>${minifyFunctionSource(convertFunctionToArrow(value.toString()))}</end>`
      )
    } else if (
      typeof value === 'string' &&
      value.startsWith('<start>') &&
      value.endsWith('</end>')
    ) {
      // 来自 ast-parser 的字符串形式函数
      const inner = value.substring(7, value.length - 6)
      const functionKey = `${filePath}-${key}`
      result[key] = functionKey
      cachedFunctions.set(
        functionKey,
        `<start>${minifyFunctionSource(inner)}</end>`
      )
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

export function removeCustomTagFunctionFromJSXAll(str: string): string {
  return str.replace(/"<start>([\s\S]*?)<\/end>"/g, (_, inner) => {
    try {
      return JSON.parse('"' + inner + '"')
    } catch {
      return inner.replace(/\\n/g, '\n').replace(/\\"/g, '"')
    }
  })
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
