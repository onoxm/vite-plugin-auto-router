import fg from 'fast-glob'
import fs from 'node:fs'
import path from 'node:path'
import {
  convertFunctionToArrow,
  getDefaultExportContent,
  getRelativePath,
  getRelativeProjectPath,
  hasDefaultExport,
  normalizePathWithWindows,
  writeFile
} from '../utils'
import { createBaseRoutes } from './createBaseRoutes'
import { formatRoutes } from './formatRoutes'
import {
  formatTemplate,
  generateComponentList,
  generateImportList
} from './formatTemplate'
import { generateReactRoutesTemplate } from './generateReactRoutesTemplate'
import type { CachedRoute, PageConfig } from './types'

const PATH_SEPARATOR_REGEX = /[/\\]/
const NON_ALPHANUMERIC_REGEX = /[^a-zA-Z0-9]/g
const LEADING_DIGIT_REGEX = /^(\d)/
const INDEX_TSX_SUFFIX = 'index.tsx'
const INDEX_JSX_SUFFIX = 'index.jsx'
const INDEX_TS_SUFFIX = 'index.ts'
const INDEX_JS_SUFFIX = 'index.js'

/**
 * 规范化 index.tsx 为 index.ts
 */
const normalizeIndexPath = (filePath: string, useTs: boolean): string => {
  return filePath.includes(useTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX)
    ? filePath.replace(
        useTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX,
        useTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
      )
    : filePath
}

/**
 * 首字母大写
 */
const capitalize = (str: string): string => {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase()
}

/**
 * 清理路径部分，替换非字母数字字符
 */
const cleanPathPart = (part: string): string => {
  return part
    .replace(NON_ALPHANUMERIC_REGEX, '_')
    .replace(LEADING_DIGIT_REGEX, '_$1')
}

/**
 * 根据路径生成符合 React 组件规范的组件名
 * @param filePath 文件路径
 * @returns 符合 React 组件规范的组件名
 * @example
 * generateComponentName('/pages/user/[id]/index.tsx') // 返回 'User_Id_Index'
 * generateComponentName('/pages/about.tsx') // 返回 'About'
 * generateComponentName('/pages/lib/[id].tsx') // 返回 'Lib_Id'
 */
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

/**
 * 生成唯一的组件名
 */
const generateUniqueComponentName = (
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

const formatFunction = <T extends Record<string, any>>(
  filePath: string,
  content: T,
  cachedFunctions: Map<string, string>
): Record<string, any> => {
  const result: Record<string, any> = {}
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

const processModuleFile = (
  filePath: string,
  projectRoot: string,
  targetPath: string,
  routesMap: Record<string, string>,
  cachedRoutes: Map<string, CachedRoute>,
  componentNames: Set<string>,
  useTs: boolean
): void => {
  const relativeProjectPath = getRelativeProjectPath(filePath, projectRoot)
  const normalizedPath = normalizeIndexPath(relativeProjectPath, useTs)
  const relativeTargetPath = normalizePathWithWindows(
    getRelativePath(targetPath, filePath)
  )

  const baseComponentName = generateComponentName(relativeTargetPath)
  const componentName = generateUniqueComponentName(
    baseComponentName,
    componentNames
  )
  const key = `element(${relativeTargetPath})`

  routesMap[`/${normalizedPath}`] = key
  cachedRoutes.set(key, {
    path: relativeTargetPath,
    componentName
  })
}

const processConfigFile = (
  filePath: string,
  projectRoot: string,
  configsMap: Record<string, PageConfig>,
  cachedFunctions: Map<string, string>
): void => {
  const relativeProjectPath = getRelativeProjectPath(filePath, projectRoot)
  configsMap[`/${relativeProjectPath}`] = formatFunction(
    relativeProjectPath,
    getDefaultExportContent(filePath),
    cachedFunctions
  )
}

function formatPagePath(
  pageRule: string,
  pageDir: string,
  projectRoot: string,
  targetPath: string,
  type: 'module' | 'config',
  cachedRoutes: Map<string, CachedRoute>,
  componentNames: Set<string>,
  cachedFunctions: Map<string, string>,
  useTs: boolean
): Record<string, string> | Record<string, PageConfig> {
  const result: Record<string, any> = {}
  const normalizedPattern = pageRule.replace(/^\/+/, '')
  const files = fg
    .sync(normalizedPattern, {
      cwd: pageDir,
      absolute: true,
      onlyFiles: true
    })
    .filter(hasDefaultExport)

  for (const filePath of files) {
    if (type === 'module') {
      if (filePath.includes('.config.')) continue
      processModuleFile(
        filePath,
        projectRoot,
        targetPath,
        result,
        cachedRoutes,
        componentNames,
        useTs
      )
    } else {
      processConfigFile(filePath, projectRoot, result, cachedFunctions)
    }
  }

  return result
}

export const generateReactRoutes = async (
  pagesDir: string,
  projectRoot: string,
  routesDir: string,
  lazy: boolean,
  useTs: boolean
) => {
  const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

  if (!fs.existsSync(resolvedPagesDir)) {
    throw new Error(
      `[ono-auto-router] Pages directory does not exist: ${resolvedPagesDir}`
    )
  }

  const cachedRoutes: Map<string, CachedRoute> = new Map()
  const componentNames: Set<string> = new Set()
  const cachedFunctions: Map<string, string> = new Map()

  const pagesString = formatPagePath(
    '/**/*.{jsx,tsx}',
    resolvedPagesDir,
    projectRoot,
    routesDir,
    'module',
    cachedRoutes,
    componentNames,
    cachedFunctions,
    useTs
  ) as Record<string, string>
  const pagesModule = formatPagePath(
    '/**/*.config.{js,ts,jsx,tsx}',
    resolvedPagesDir,
    projectRoot,
    routesDir,
    'config',
    cachedRoutes,
    componentNames,
    cachedFunctions,
    useTs
  ) as Record<string, PageConfig>

  const baseRoutes = await createBaseRoutes(pagesString, pagesModule, useTs)
  const formattedRoutes = formatRoutes(baseRoutes)

  const temp = formatTemplate(
    generateReactRoutesTemplate(
      formattedRoutes,
      generateImportList(lazy, cachedRoutes),
      generateComponentList(lazy, cachedRoutes),
      useTs
    ),
    cachedRoutes,
    cachedFunctions,
    lazy
  )

  writeFile(routesDir, temp)
}
