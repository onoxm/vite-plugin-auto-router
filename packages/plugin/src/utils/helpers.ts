import fs from 'node:fs'
import path from 'node:path'
import {
  hasDefaultExportInContent,
  parseConfigContent,
  type ParsedConfigResult
} from '../parser'
import { isCodeFragment } from './code-fragment'
import { readFileWithCache } from './files'
import { logError, warn } from './logger'
import { convertFunctionToArrow, minifyFunctionSource } from './minify-function'

const PATH_SEPARATOR_REGEX = /[/\\]/
const NON_ALPHANUMERIC_REGEX = /[^a-zA-Z0-9]/g
const LEADING_DIGIT_REGEX = /^(\d)/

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
    .filter(part => part !== 'src')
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

export async function hasDefaultExport(filePath: string): Promise<boolean> {
  try {
    const content = await readFileWithCache(filePath)
    return hasDefaultExportInContent(content)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      logError(`Read error:`, err)
    }
    return false
  }
}

export async function getDefaultExportContent(
  filePath: string
): Promise<ParsedConfigResult | null> {
  try {
    const content = await readFileWithCache(filePath)
    return parseConfigContent(content)
  } catch (err) {
    warn(
      `Failed to parse config file: ${filePath}\n  ${err instanceof Error ? err.message : String(err)}`,
      err
    )
    return null
  }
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
  routesFile?: string,
  isTs?: boolean
) => {
  let resultRoutesFile = routesFile
  if (!resultRoutesFile) {
    const ts =
      isTs !== undefined
        ? isTs
        : fs.existsSync(path.resolve(projectRoot, 'tsconfig.json'))
    resultRoutesFile = path.resolve(
      projectRoot,
      ROUTER_FILE_MAP[framework][ts ? 'ts' : 'js']
    )
  } else {
    resultRoutesFile = path.resolve(projectRoot, resultRoutesFile)
  }
  return resultRoutesFile
}
