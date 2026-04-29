import fg from 'fast-glob'
import {
  formatFunction,
  generateComponentName,
  generateUniqueComponentName,
  getDefaultExportContent,
  getRelativePath,
  getRelativeProjectPath,
  hasDefaultExport,
  INDEX_JS_SUFFIX,
  INDEX_TS_SUFFIX,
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
import { replacePaths } from './replacePaths'
import type { CachedRoute, PageConfig } from './types'

const INDEX_TSX_SUFFIX = 'index.tsx'
const INDEX_JSX_SUFFIX = 'index.jsx'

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

const processComponentFile = (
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
  type: 'component' | 'config',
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
    if (type === 'component') {
      if (filePath.includes('.config.')) continue
      processComponentFile(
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
  resolvedPagesDir: string,
  projectRoot: string,
  routesDir: string,
  lazy: boolean,
  useTs: boolean,
  keepHome: boolean,
  keepRoot: boolean
) => {
  const cachedRoutes: Map<string, CachedRoute> = new Map()
  const componentNames: Set<string> = new Set()
  const cachedFunctions: Map<string, string> = new Map()

  const pagesComponent = formatPagePath(
    '/**/*.{jsx,tsx}',
    resolvedPagesDir,
    projectRoot,
    routesDir,
    'component',
    cachedRoutes,
    componentNames,
    cachedFunctions,
    useTs
  ) as Record<string, string>
  const pagesConfig = formatPagePath(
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

  const baseRoutes = await createBaseRoutes(
    pagesComponent,
    pagesConfig,
    pagesDir,
    useTs,
    keepHome,
    keepRoot
  )
  const formattedRoutes = replacePaths(formatRoutes(baseRoutes))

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
