import fs from 'node:fs'
import path from 'node:path'
import {
  convertFunctionToArrow,
  minifyFunctionSource
} from '../codegen/minify-function'
import { hasDefaultExportInContent, parseConfigContent } from '../parser'
import { isCodeFragment } from './code-fragment'

const PATH_SEPARATOR_REGEX = /[/\\]/
const NON_ALPHANUMERIC_REGEX = /[^a-zA-Z0-9]/g
const LEADING_DIGIT_REGEX = /^(\d)/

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

/**
 * 从 configPattern 中解析出所有匹配的文件扩展名
 * - `** /*.config.ts` → `['.config.ts']`
 * - `** /*.config.{js,ts}` → `['.config.js', '.config.ts']`
 * - `** /*.meta.ts` → `['.meta.ts']`
 * - `** /*.meta.{js,ts}` → `['.meta.js', '.meta.ts']`
 * 用于 HMR：只有当这些扩展名的文件发生变化时才重新生成路由
 */
export function extractConfigExtsFromPattern(pattern: string): string[] {
  if (typeof pattern !== 'string' || pattern === '') {
    return ['.config.js', '.config.ts']
  }
  const afterStar = pattern.match(/\*\*\/\*\.(.*)$/)?.[1]
  if (!afterStar) return ['.config.js', '.config.ts']

  const braceMatch = afterStar.match(/^(.*?)\.?\{([^}]+)\}$/)
  if (braceMatch) {
    const prefix = braceMatch[1]
    const exts = braceMatch[2]
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
    return exts.map(ext => (prefix ? `.${prefix}.${ext}` : `.${ext}`))
  }

  return [`.${afterStar}`]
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

export function hasDefaultExport(filePath: string): boolean {
  try {
    const content = fs.readFileSync(filePath, 'utf-8')
    return hasDefaultExportInContent(content)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      console.warn(`[ono-auto-router] File not found: ${filePath}`)
    } else {
      console.error(`[ono-auto-router] Read error:`, error)
    }
    return false
  }
}

export function getDefaultExportContent(filePath: string) {
  try {
    const content = fs.readFileSync(filePath, 'utf-8')
    const astResult = parseConfigContent(content, filePath)
    if (astResult && Object.keys(astResult).length > 0) {
      return astResult
    }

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
