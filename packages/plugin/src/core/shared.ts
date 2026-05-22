/**
 * 共享工具函数
 * @description 提供 generator 和 scanner 共享的逻辑
 */

import {
  extractIdentifier,
  formatFunction,
  generateComponentName,
  generateUniqueComponentName,
  getDefaultExportContent,
  getRelativePath,
  getRelativeProjectPath,
  globSync,
  hasDefaultExport,
  normalizePathWithWindows
} from '../utils'
import type { CachedRoute, PageConfigBase } from './types'

export interface ProcessComponentFileOptions {
  filePath: string
  projectRoot: string
  targetPath: string
  routesMap: Record<string, string>
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  useTs: boolean
  componentKeyPrefix: string
  normalizeIndexPath: (filePath: string, useTs: boolean) => string
}

export interface ProcessConfigFileOptions {
  filePath: string
  projectRoot: string
  configsMap: Record<string, PageConfigBase>
  cachedFunctions: Map<string, string>
}

export interface FormatPagePathOptions {
  pageRule: string
  pageDir: string
  projectRoot: string
  targetPath: string
  type: 'component' | 'config'
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
  useTs: boolean
  configPattern: string
  componentKeyPrefix: string
  normalizeIndexPath: (filePath: string, useTs: boolean) => string
  filterFiles?: (files: string[]) => string[]
  skipDefaultExportCheck?: boolean
}

/**
 * 处理组件文件
 * @description 提取组件信息并生成唯一名称
 */
export function processComponentFile(
  options: ProcessComponentFileOptions
): void {
  const {
    filePath,
    projectRoot,
    targetPath,
    routesMap,
    cachedRoutes,
    componentNames,
    useTs,
    componentKeyPrefix,
    normalizeIndexPath
  } = options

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
  const key = `${componentKeyPrefix}(${relativeTargetPath})`

  routesMap[`/${normalizedPath}`] = key
  cachedRoutes.set(key, {
    path: relativeTargetPath,
    componentName
  })
}

/**
 * 处理配置文件
 * @description 解析 defineConfig 导出的配置项
 */
export function processConfigFile(options: ProcessConfigFileOptions): void {
  const { filePath, projectRoot, configsMap, cachedFunctions } = options

  const relativeProjectPath = getRelativeProjectPath(filePath, projectRoot)
  const content = getDefaultExportContent(filePath)
  if (content && typeof content === 'object') {
    configsMap[`/${relativeProjectPath}`] = formatFunction(
      relativeProjectPath,
      content,
      cachedFunctions
    )
  }
}

/**
 * 格式化页面路径
 * @description 查找匹配的文件并处理
 */
export function formatPagePath<T>(
  options: FormatPagePathOptions
): Record<string, T> | Record<string, PageConfigBase> {
  const {
    pageRule,
    pageDir,
    projectRoot,
    targetPath,
    type,
    cachedRoutes,
    componentNames,
    cachedFunctions,
    useTs,
    configPattern,
    componentKeyPrefix,
    normalizeIndexPath,
    filterFiles,
    skipDefaultExportCheck = false
  } = options

  const result: Record<string, unknown> = {}
  const normalizedPattern = pageRule.replace(/^\/+/, '')
  let files = globSync(normalizedPattern, pageDir)

  if (filterFiles) {
    files = filterFiles(files)
  } else if (type === 'config' || !skipDefaultExportCheck) {
    files = files.filter(hasDefaultExport)
  }

  const identifier = extractIdentifier(configPattern)

  for (const filePath of files) {
    if (type === 'component') {
      if (filePath.includes(identifier)) continue
      processComponentFile({
        filePath,
        projectRoot,
        targetPath,
        routesMap: result as Record<string, string>,
        cachedRoutes,
        componentNames,
        useTs,
        componentKeyPrefix,
        normalizeIndexPath
      })
    } else {
      processConfigFile({
        filePath,
        projectRoot,
        configsMap: result as Record<string, PageConfigBase>,
        cachedFunctions
      })
    }
  }

  return result as Record<string, T> | Record<string, PageConfigBase>
}
