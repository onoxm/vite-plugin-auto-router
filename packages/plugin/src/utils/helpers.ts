import fs from 'node:fs'
import path from 'node:path'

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

    const content = fs.readFileSync(filePath, 'utf-8')
    return DEFAULT_EXPORT_REGEX.test(content)
  } catch (error) {
    console.error(`[ono-auto-router] Read error:`, error)
    return false
  }
}

export function getDefaultExportContent(filePath: string) {
  try {
    const content = fs.readFileSync(filePath, 'utf-8')

    const match = content.match(/export\s+default\s+([\s\S]*?)(?=\n\w|$)/)

    if (!match) {
      console.warn(`[ono-auto-router] No export default found in: ${filePath}`)
      return null
    }

    const defaultExportContent = match[1].trim()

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
        `<start>${convertFunctionToArrow(value.toString())}</end>`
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

function removeCustomTagFunctionFromJSX(str: string): string {
  return str.replace(/"<start>([\s\S]*?)<\/end>"/g, '$1')
}

export function removeCustomTagFunctionFromJSXAll(str: string): string {
  let result = str

  while (true) {
    const newResult = removeCustomTagFunctionFromJSX(result)
    if (newResult === result) break
    result = newResult
  }

  return result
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
