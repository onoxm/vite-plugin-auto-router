/**
 * 文件扫描器
 * @description 用于扫描 pages 目录下的组件文件和配置文件
 * 支持 React 和 Vue 两种框架的差异化处理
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
  INDEX_JS_SUFFIX,
  INDEX_TS_SUFFIX,
  normalizePathWithWindows
} from '../utils'
import type { PageConfigBase, ScanOptions, ScanResult } from './types'

export interface FileHandlerConfig {
  componentExts: string[]
  configExts: string[]
  indexFileSuffix: string
  normalizeIndexPath: (filePath: string, useTs: boolean) => string
  componentKeyPrefix: string
}

/**
 * 创建文件扫描器工厂函数
 * @param handlerConfig 文件处理配置（组件扩展名、配置文件扩展名等）
 * @returns 扫描函数
 */
export function createScanner<T>(handlerConfig: FileHandlerConfig) {
  const normalizeIndexPath = handlerConfig.normalizeIndexPath

  /**
   * 处理组件文件
   * @description 提取组件信息并生成唯一名称
   */
  function processComponentFile(
    filePath: string,
    projectRoot: string,
    targetPath: string,
    routesMap: Record<string, T>,
    cachedRoutes: Map<string, { path: string; componentName: string }>,
    componentNames: Set<string>,
    useTs: boolean
  ): void {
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
    const key = `${handlerConfig.componentKeyPrefix}(${relativeTargetPath})`

    routesMap[`/${normalizedPath}`] = key as unknown as T
    cachedRoutes.set(key, {
      path: relativeTargetPath,
      componentName
    })
  }

  /**
   * 处理配置文件
   * @description 解析 defineConfig 导出的配置项
   */
  function processConfigFile(
    filePath: string,
    projectRoot: string,
    configsMap: Record<string, PageConfigBase>,
    cachedFunctions: Map<string, string>
  ): void {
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
  function formatPagePath(
    pageRule: string,
    pageDir: string,
    projectRoot: string,
    targetPath: string,
    type: 'component' | 'config',
    cachedRoutes: Map<string, { path: string; componentName: string }>,
    componentNames: Set<string>,
    cachedFunctions: Map<string, string>,
    useTs: boolean,
    configPattern: string,
    filterFiles?: (files: string[]) => string[]
  ): Record<string, T> | Record<string, PageConfigBase> {
    const result: Record<string, unknown> = {}
    const normalizedPattern = pageRule.replace(/^\/+/, '')
    let files = globSync(normalizedPattern, pageDir)

    if (filterFiles) {
      files = filterFiles(files)
    } else if (type === 'config') {
      files = files.filter(hasDefaultExport)
    }

    const identifier = extractIdentifier(configPattern)

    for (const filePath of files) {
      if (type === 'component') {
        if (filePath.includes(identifier)) continue
        processComponentFile(
          filePath,
          projectRoot,
          targetPath,
          result as Record<string, T>,
          cachedRoutes,
          componentNames,
          useTs
        )
      } else {
        processConfigFile(
          filePath,
          projectRoot,
          result as Record<string, PageConfigBase>,
          cachedFunctions
        )
      }
    }

    return result as Record<string, T> | Record<string, PageConfigBase>
  }

  /**
   * 执行文件扫描
   * @description 扫描组件文件和配置文件，返回完整结果
   */
  return function scan(
    options: ScanOptions & { configPattern: string },
    filterFiles?: (files: string[]) => string[]
  ): ScanResult<T> {
    const {
      resolvedPagesDir,
      projectRoot,
      targetPath,
      useTs = false,
      configPattern
    } = options

    const cachedRoutes: Map<string, { path: string; componentName: string }> =
      new Map()
    const componentNames: Set<string> = new Set()
    const cachedFunctions: Map<string, string> = new Map()

    const pagesComponent = formatPagePath(
      `/**/*.{${handlerConfig.componentExts.join(',')}}`,
      resolvedPagesDir,
      projectRoot,
      targetPath,
      'component',
      cachedRoutes,
      componentNames,
      cachedFunctions,
      useTs,
      configPattern,
      filterFiles
    ) as Record<string, T>

    const pagesConfig = formatPagePath(
      configPattern,
      resolvedPagesDir,
      projectRoot,
      targetPath,
      'config',
      cachedRoutes,
      componentNames,
      cachedFunctions,
      useTs,
      configPattern
    ) as Record<string, PageConfigBase>

    return {
      components: pagesComponent,
      configs: pagesConfig,
      cachedRoutes,
      componentNames,
      cachedFunctions
    }
  }
}

/**
 * React 框架文件处理配置
 */
export const reactHandlerConfig: FileHandlerConfig = {
  componentExts: ['jsx', 'tsx'],
  configExts: ['js', 'ts', 'jsx', 'tsx'],
  indexFileSuffix: 'index.tsx',
  normalizeIndexPath: (filePath: string, useTs: boolean): string => {
    const INDEX_TSX_SUFFIX = 'index.tsx'
    const INDEX_JSX_SUFFIX = 'index.jsx'
    return filePath.includes(useTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX)
      ? filePath.replace(
          useTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX,
          useTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
        )
      : filePath
  },
  componentKeyPrefix: 'element'
}

/**
 * Vue 框架文件处理配置
 */
export const vueHandlerConfig: FileHandlerConfig = {
  componentExts: ['vue'],
  configExts: ['js', 'ts'],
  indexFileSuffix: 'index.vue',
  normalizeIndexPath: (filePath: string, useTs: boolean): string => {
    const INDEX_VUE_SUFFIX = 'index.vue'
    return filePath.replace(
      INDEX_VUE_SUFFIX,
      useTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
    )
  },
  componentKeyPrefix: 'component'
}
