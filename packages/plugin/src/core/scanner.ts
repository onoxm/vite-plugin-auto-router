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

export function createScanner<T>(handlerConfig: FileHandlerConfig) {
  const normalizeIndexPath = handlerConfig.normalizeIndexPath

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

  function processConfigFile(
    filePath: string,
    projectRoot: string,
    configsMap: Record<string, PageConfigBase>,
    cachedFunctions: Map<string, string>
  ): void {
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
    cachedRoutes: Map<string, { path: string; componentName: string }>,
    componentNames: Set<string>,
    cachedFunctions: Map<string, string>,
    useTs: boolean,
    filterFiles?: (files: string[]) => string[]
  ): Record<string, T> | Record<string, PageConfigBase> {
    const result: Record<string, any> = {}
    const normalizedPattern = pageRule.replace(/^\/+/, '')
    let files = fg.sync(normalizedPattern, {
      cwd: pageDir,
      absolute: true,
      onlyFiles: true
    })

    if (filterFiles) {
      files = filterFiles(files)
    } else if (type === 'config') {
      files = files.filter(hasDefaultExport)
    }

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

  return function scan(
    options: ScanOptions,
    filterFiles?: (files: string[]) => string[]
  ): ScanResult<T> {
    const { resolvedPagesDir, projectRoot, targetPath, useTs = false } = options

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
      filterFiles
    ) as Record<string, T>

    const pagesConfig = formatPagePath(
      `/**/*.config.{${handlerConfig.configExts.join(',')}}`,
      resolvedPagesDir,
      projectRoot,
      targetPath,
      'config',
      cachedRoutes,
      componentNames,
      cachedFunctions,
      useTs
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
