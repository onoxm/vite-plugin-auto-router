/**
 * 路由生成器核心模块
 * @description 提供跨框架的路由生成抽象，包含模板生成、文件扫描等功能
 *              模板字符串定义在 ./templates.ts 中集中管理
 */

import path from 'node:path'
import { normalizePathWithWindows, writeFileSync } from '../utils'
import type { FrameworkConfig } from './routes-builder'
import { createBaseRoutes, formatRoutes, replacePaths } from './routes-builder'
import type { CachedRoute, PageConfigBase, SharedScanContext } from './scanner'
import { scanComponentFiles, scanConfigFiles } from './scanner'
import {
  generateReactComponentList,
  generateReactImportList,
  generateReactTemplate,
  generateVueImportList,
  generateVueTemplate,
  getReactComponentInfoTemplates,
  getVueComponentInfoTemplates,
  type ComponentInfoTemplates,
  type GenerateTemplateParams
} from './templates'

interface TemplateFormatParams {
  temp: string
  cachedRoutes: Map<string, CachedRoute>
  cachedFunctions: Map<string, string>
  lazy: boolean
  getComponentInfo: (
    componentName: string,
    relativePath: string
  ) => ComponentInfoTemplates
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function replacePlaceholder(
  content: string,
  key: string,
  value: string
): string {
  // 同时匹配三种格式："key" 或 'key' 或裸 key
  const quoted = new RegExp(`["']${escapeRegExp(key)}["']`, 'g')
  if (quoted.test(content)) {
    return content.replace(quoted, value)
  }
  return content.replace(new RegExp(escapeRegExp(key), 'g'), value)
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
    result = replacePlaceholder(
      result,
      key,
      lazy ? info.lazyComponent! : info.component
    )
  }

  for (const [key, value] of cachedFunctions) {
    result = replacePlaceholder(result, key, value)
  }

  return result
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
  generateTemplate: (params: GenerateTemplateParams) => string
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
 *              传入 pages 目录的绝对路径（resolvedPagesDir）和项目根目录，
 *              相对路径在内部自动派生
 */
export function generateRoutes({
  resolvedPagesDir,
  projectRoot,
  routesPath,
  lazy,
  isTs,
  keepHome,
  keepRoot,
  config,
  configPattern
}: GenerateRoutesParams) {
  const cachedRoutes: Map<string, CachedRoute> = new Map()
  const componentNames: Set<string> = new Set()
  const cachedFunctions: Map<string, string> = new Map()
  const cachedConfigImports: SharedScanContext['cachedConfigImports'] =
    new Map()

  const pagesDir = normalizePathWithWindows(
    path.relative(projectRoot, resolvedPagesDir)
  )

  const componentPattern = `/**/*.{${config.componentExts.map(ext => ext.slice(1)).join(',')}}`

  const sharedCtx: SharedScanContext = {
    projectRoot,
    targetPath: routesPath,
    isTs,
    configPattern,
    componentKeyPrefix: config.componentKey,
    normalizeIndexPath: config.normalizeIndexPath,
    cachedRoutes,
    componentNames,
    cachedFunctions,
    cachedConfigImports
  }

  const pagesComponent = scanComponentFiles(
    componentPattern,
    resolvedPagesDir,
    config.filterComponentFiles
      ? (files: string[]) =>
          config.filterComponentFiles!(resolvedPagesDir, files)
      : undefined,
    !config.filterComponentFiles,
    sharedCtx
  )

  const pagesConfig = scanConfigFiles(
    configPattern,
    resolvedPagesDir,
    sharedCtx
  ) as Record<string, PageConfigBase>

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
    config.generateTemplate({
      routes: formattedRoutes,
      importList,
      componentList,
      isTs,
      lazy,
      configImports: cachedConfigImports
    }),
    cachedRoutes,
    cachedFunctions,
    lazy
  )

  writeFileSync(routesPath, temp)
}

// ============================================================================
// 框架 adapter 辅助常量 & 函数（仅用于 React/Vue 配置对象内部）
// ============================================================================

const INDEX_TS_SUFFIX = 'index.ts'
const INDEX_JS_SUFFIX = 'index.js'
const INDEX_TSX_SUFFIX = 'index.tsx'
const INDEX_JSX_SUFFIX = 'index.jsx'
const INDEX_VUE_SUFFIX = 'index.vue'

const normalizeReactIndexPath = (filePath: string, isTs: boolean): string => {
  const sourceSuffix = isTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX
  const targetSuffix = isTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
  return filePath.includes(sourceSuffix)
    ? filePath.replace(sourceSuffix, targetSuffix)
    : filePath
}

const normalizeVueIndexPath = (filePath: string, isTs: boolean): string => {
  return filePath.replace(
    INDEX_VUE_SUFFIX,
    isTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
  )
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
  filterComponentFiles: (pageDir: string, files: string[]) => {
    const normalizedDir = pageDir.replaceAll('\\', '/')
    return files.filter(filePath => {
      const isIndexFile = filePath.endsWith('index.vue')
      const relativePath = filePath.replace(normalizedDir, '')
      const isTopLevelFile = relativePath.split('/').length === 2
      return isIndexFile || isTopLevelFile
    })
  },
  generateTemplate: generateVueTemplate,
  formatTemplate: formatVueTemplate,
  generateImportList: generateVueImportList
}
