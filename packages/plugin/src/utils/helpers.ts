import fs from 'node:fs'
import path from 'node:path'
// 直引 config-parser 而非 '../parser' barrel：barrel 会把整个 parser 子树
// （其中多个模块反向依赖 utils）拉进本文件的依赖图，只用一个子模块时不要走 barrel
import {
  hasDefaultExportInContent,
  parseConfigContent,
  type ParsedConfigResult
} from '../parser/config-parser'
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

export interface DuplicatePropertyConflict<T> {
  /** 重复出现的属性值 */
  value: T[keyof T]
  /** 持有该值的全部条目（按原顺序），长度必然 ≥ 2 */
  items: T[]
}

/**
 * 找出首个出现重复的属性值及其全部命中项
 * @description 只回答「有没有重复」的写法拿不到是哪个值重复，于是报错消息里
 *              既没有值、也没有来源，用户无从定位。这里返回冲突值与命中项，
 *              交由调用方拼出可定位的信息（见 `assertNoDuplicatePaths`）。
 * @returns 无重复时返回 null
 */
export const findDuplicateProperty = <T>(
  items: T[],
  propName: keyof T
): DuplicatePropertyConflict<T> | null => {
  const groups = new Map<T[keyof T], T[]>()
  for (const item of items) {
    const value = item[propName]
    const group = groups.get(value)
    if (group) group.push(item)
    else groups.set(value, [item])
  }
  for (const [value, group] of groups) {
    if (group.length > 1) return { value, items: group }
  }
  return null
}

export const replaceBracketsWithColon = (path: string): string => {
  return path.replace(/\[([^\]]+)\]/g, ':$1')
}

export const useTs = (projectRoot: string) => {
  return fs.existsSync(path.resolve(projectRoot, 'tsconfig.json'))
}

/**
 * 路由文件（虚拟模块）的绝对路径
 * @description `isTs` 为**必填**：省略时按 tsconfig.json 现探一次的旧兜底分支没有任何调用方，
 *              却把「怎么判定 TS 项目」这件事变成了两处实现（另一处是 `useTs`）。
 *              判定只留 `useTs` 一个维护点，调用方算好再传进来。
 */
export const formatRoutesFile = (
  framework: 'react' | 'vue',
  projectRoot: string,
  isTs: boolean
) => {
  return path.resolve(
    projectRoot,
    ROUTER_FILE_MAP[framework][isTs ? 'ts' : 'js']
  )
}
