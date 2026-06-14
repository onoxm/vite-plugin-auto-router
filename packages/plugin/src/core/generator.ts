/**
 * 路由生成器核心模块
 * @description 提供跨框架的路由生成抽象，包含模板生成、文件扫描等功能
 *              模板字符串定义在 ./templates.ts 中集中管理
 */

import {
  normalizeReactIndexPath,
  normalizeVueIndexPath,
  removeCustomTagFunctionFromJSXAll,
  writeFile
} from '../utils'
import type { FrameworkConfig } from './routes'
import { createBaseRoutes, formatRoutes, replacePaths } from './routes'
import type { CachedRoute, PageConfig } from './scanner'
import { formatPagePath as formatPagePathShared } from './scanner'
import {
  generateReactComponentList,
  generateReactImportList,
  generateReactTemplate,
  generateVueImportList,
  generateVueTemplate,
  getReactComponentInfoTemplates,
  getVueComponentInfoTemplates
} from './templates'

interface ComponentInfo {
  import: string
  component: string
  lazy?: string
  lazyComponent?: string
}

interface TemplateFormatParams {
  temp: string
  cachedRoutes: Map<string, CachedRoute>
  cachedFunctions: Map<string, string>
  lazy: boolean
  getComponentInfo: (
    componentName: string,
    relativePath: string
  ) => ComponentInfo
}

const formatTemplateCommon = ({
  temp,
  cachedRoutes,
  cachedFunctions,
  lazy,
  getComponentInfo
}: TemplateFormatParams): string => {
  let result = temp

  for (const [key, value] of cachedRoutes) {
    const info = getComponentInfo(value.componentName, value.path)
    result = result.replace(key, lazy ? info.lazyComponent! : info.component)
  }

  for (const [key, value] of cachedFunctions) {
    result = result.replace(key, value)
  }

  return removeCustomTagFunctionFromJSXAll(result)
}

export const formatReactTemplate = (
  temp: string,
  cachedRoutes: Map<string, CachedRoute>,
  cachedFunctions: Map<string, string>,
  lazy: boolean
): string => {
  return formatTemplateCommon({
    temp,
    cachedRoutes,
    cachedFunctions,
    lazy,
    getComponentInfo: getReactComponentInfoTemplates
  })
}

export const formatVueTemplate = (
  temp: string,
  cachedRoutes: Map<string, CachedRoute>,
  cachedFunctions: Map<string, string>,
  lazy: boolean
): string => {
  return formatTemplateCommon({
    temp,
    cachedRoutes,
    cachedFunctions,
    lazy,
    getComponentInfo: getVueComponentInfoTemplates
  })
}

export interface GeneratorConfig extends FrameworkConfig {
  framework: 'react' | 'vue'
  indexExts: string[]
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  filterComponentFiles?: (pageDir: string, files: string[]) => string[]
  generateTemplate: (
    formattedRoutes: unknown[],
    importList: string[],
    componentList: string[],
    isTs: boolean,
    lazy: boolean,
    cachedRoutes: Map<string, CachedRoute>
  ) => string
  formatTemplate: (
    template: string,
    cachedRoutes: Map<string, CachedRoute>,
    cachedFunctions: Map<string, string>,
    lazy: boolean
  ) => string
  generateImportList: (
    lazy: boolean,
    cachedRoutes: Map<string, CachedRoute>
  ) => string[]
  generateComponentList?: (
    lazy: boolean,
    cachedRoutes: Map<string, CachedRoute>
  ) => string[]
}

export interface GenerateRoutesParams {
  pagesDir: string
  resolvedPagesDir: string
  projectRoot: string
  routesPath: string
  lazy: boolean
  isTs: boolean
  keepHome: boolean
  keepRoot: boolean
  config: GeneratorConfig
  configPattern: string
}

/**
 * 生成路由文件核心函数
 * @description 执行完整的路由生成流程：扫描 → 解析 → 构建 → 写入
 */
export const generateRoutes = async ({
  pagesDir,
  resolvedPagesDir,
  projectRoot,
  routesPath,
  lazy,
  isTs,
  keepHome,
  keepRoot,
  config,
  configPattern
}: GenerateRoutesParams) => {
  const cachedRoutes: Map<string, CachedRoute> = new Map()
  const componentNames: Set<string> = new Set()
  const cachedFunctions: Map<string, string> = new Map()

  const componentPattern = `/**/*.{${config.componentExts.map(ext => ext.slice(1)).join(',')}}`

  const pagesComponent = formatPagePathShared({
    pageRule: componentPattern,
    pageDir: resolvedPagesDir,
    projectRoot,
    targetPath: routesPath,
    type: 'component',
    cachedRoutes,
    componentNames,
    cachedFunctions,
    isTs,
    configPattern,
    componentKeyPrefix: config.componentKey,
    normalizeIndexPath: config.normalizeIndexPath,
    filterFiles: config.filterComponentFiles
      ? (files: string[]) =>
          config.filterComponentFiles!(resolvedPagesDir, files)
      : undefined,
    skipDefaultExportCheck: !!config.filterComponentFiles
  }) as Record<string, string>

  const pagesConfig = formatPagePathShared({
    pageRule: configPattern,
    pageDir: resolvedPagesDir,
    projectRoot,
    targetPath: routesPath,
    type: 'config',
    cachedRoutes,
    componentNames,
    cachedFunctions,
    isTs,
    configPattern,
    componentKeyPrefix: config.componentKey,
    normalizeIndexPath: config.normalizeIndexPath
  }) as Record<string, PageConfig>

  const baseRoutes = createBaseRoutes({
    pagesComponent,
    pagesConfig,
    pagesDir,
    isTs,
    keepHome,
    keepRoot,
    config,
    configPattern
  })
  const formattedRoutes = replacePaths(formatRoutes(baseRoutes, config))

  const importList = config.generateImportList(lazy, cachedRoutes)
  const componentList = config.generateComponentList
    ? config.generateComponentList(lazy, cachedRoutes)
    : []
  const temp = config.formatTemplate(
    config.generateTemplate(
      formattedRoutes,
      importList,
      componentList,
      isTs,
      lazy,
      cachedRoutes
    ),
    cachedRoutes,
    cachedFunctions,
    lazy
  )

  writeFile(routesPath, temp)
}

export const reactAdapter: GeneratorConfig = {
  framework: 'react',
  componentKey: 'element',
  componentExts: ['.tsx', '.jsx'],
  notFoundPath: '/*',
  indexKey: 'index',
  indexValue: true,
  indexExts: ['index.tsx', 'index.jsx'],
  normalizedIndexExts: ['index.ts', 'index.js'],
  autoRouterExts: { ts: '.tsx', js: '.jsx' },
  checkComponentExists: true,
  normalizeIndexPath: normalizeReactIndexPath,
  generateTemplate: generateReactTemplate,
  formatTemplate: formatReactTemplate,
  generateImportList: generateReactImportList,
  generateComponentList: generateReactComponentList
}

export const vueAdapter: GeneratorConfig = {
  framework: 'vue',
  componentKey: 'component',
  componentExts: ['.vue'],
  notFoundPath: '/:pathMatch(.*)*',
  indexKey: 'path',
  indexValue: '',
  indexExts: ['index.vue'],
  normalizedIndexExts: ['index.ts', 'index.js'],
  autoRouterExts: { ts: '.ts', js: '.js' },
  normalizeIndexPath: normalizeVueIndexPath,
  filterComponentFiles: (pageDir: string, files: string[]) =>
    files
      .map(f => {
        if (f.includes('index.vue')) return f
        else {
          const pathArr = f
            .replace(pageDir.replaceAll('\\', '/'), '')
            .split('/')
          if (pathArr.length === 2) return f
        }
      })
      .filter(Boolean) as string[],
  generateTemplate: generateVueTemplate,
  formatTemplate: formatVueTemplate,
  generateImportList: generateVueImportList
}
