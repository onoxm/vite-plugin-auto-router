/**
 * 文件扫描器
 * @description 用于扫描 pages 目录下的组件文件和配置文件
 * 支持 React 和 Vue 两种框架的差异化处理
 */

import { INDEX_JS_SUFFIX, INDEX_TS_SUFFIX } from '../utils'
import { formatPagePath as formatPagePathShared } from './shared'
import type {
  CachedRoute,
  PageConfigBase,
  ScanOptions,
  ScanResult
} from './types'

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

    const cachedRoutes: Map<string, CachedRoute> = new Map()
    const componentNames: Set<string> = new Set()
    const cachedFunctions: Map<string, string> = new Map()

    const pagesComponent = formatPagePathShared<T>({
      pageRule: `/**/*.{${handlerConfig.componentExts.join(',')}}`,
      pageDir: resolvedPagesDir,
      projectRoot,
      targetPath,
      type: 'component',
      cachedRoutes,
      componentNames,
      cachedFunctions,
      useTs,
      configPattern,
      componentKeyPrefix: handlerConfig.componentKeyPrefix,
      normalizeIndexPath: handlerConfig.normalizeIndexPath,
      filterFiles,
      skipDefaultExportCheck: !!filterFiles
    }) as Record<string, T>

    const pagesConfig = formatPagePathShared({
      pageRule: configPattern,
      pageDir: resolvedPagesDir,
      projectRoot,
      targetPath,
      type: 'config',
      cachedRoutes,
      componentNames,
      cachedFunctions,
      useTs,
      configPattern,
      componentKeyPrefix: handlerConfig.componentKeyPrefix,
      normalizeIndexPath: handlerConfig.normalizeIndexPath
    }) as Record<string, PageConfigBase>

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
