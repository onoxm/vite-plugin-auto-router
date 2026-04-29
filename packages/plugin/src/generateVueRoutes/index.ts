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
import { formatTemplate, generateImportList } from './formatTemplate'
import { generateVueRoutesTemplate } from './generateVueRoutesTemplate'
import { replacePaths } from './replacePaths'
import type { CachedRoute, PageConfig } from './types'

const INDEX_VUE_SUFFIX = 'index.vue'

/**
 * 规范化 index.vue 为 index.ts
 */
const normalizeIndexPath = (filePath: string, useTs: boolean): string => {
  return filePath.replace(
    INDEX_VUE_SUFFIX,
    useTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
  )
}

const filterComponentFiles = (pageDir: string, files: string[]) =>
  files
    .map(f => {
      if (f.includes('index.vue')) return f
      else {
        const pathArr = f.replace(pageDir.replaceAll('\\', '/'), '').split('/')
        if (pathArr.length === 2) return f
      }
    })
    .filter(Boolean) as string[]

const processComponentFile = (
  filePath: string,
  projectRoot: string,
  targetPath: string,
  routesMap: Record<string, string>,
  cachedRoutes: Map<string, CachedRoute>,
  componentNames: Set<string>,
  useTs: boolean
) => {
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
  const key = `component(${relativeTargetPath})`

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
) => {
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
  const baseFiles = fg.sync(normalizedPattern, {
    cwd: pageDir,
    absolute: true,
    onlyFiles: true
  })
  const files =
    type === 'component'
      ? filterComponentFiles(pageDir, baseFiles)
      : baseFiles.filter(hasDefaultExport)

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

export const generateVueRoutes = async (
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
    '/**/*.vue',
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
    '/**/*.config.{js,ts}',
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
    generateVueRoutesTemplate(
      formattedRoutes,
      generateImportList(lazy, cachedRoutes),
      useTs,
      lazy
    ),
    cachedRoutes,
    cachedFunctions,
    lazy
  )

  writeFile(routesDir, temp)
}
