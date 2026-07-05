/**
 * 路由生成器核心模块
 * @description 提供跨框架的路由生成抽象，包含模板生成、文件扫描等功能
 *              模板字符串定义在 ./templates.ts 中集中管理
 */

import path from 'node:path'
import {
  debug,
  extractIdentifier,
  logWithTime,
  normalizePathWithWindows,
  writeFileSync
} from '../utils'
import type { FrameworkConfig } from './routes-builder'
import { createBaseRoutes, formatRoutes, replacePaths } from './routes-builder'
import type {
  CachedRoute,
  ConfigImport,
  PageConfigBase,
  SharedScanContext
} from './scanner'
import { scanAllFiles } from './scanner'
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

function generateUniquePlaceholder(index: number): string {
  return `__ONO_PLACEHOLDER_${index}__`
}

const PLACEHOLDER_REGEX = /__ONO_PLACEHOLDER_(\d+)__/g

interface RegexCacheEntry {
  regex: RegExp
  keys: string[]
  timestamp: number
}

const regexCache = new Map<string, RegexCacheEntry>()
const MAX_REGEX_CACHE_SIZE = 50

function buildRegexKey(keys: string[]): string {
  return keys.join('|')
}

function getOrCreateRegex(keys: string[]): RegExp {
  const cacheKey = buildRegexKey(keys)
  const cached = regexCache.get(cacheKey)

  if (cached) {
    cached.timestamp = Date.now()
    return cached.regex
  }

  if (regexCache.size >= MAX_REGEX_CACHE_SIZE) {
    let oldestKey: string | undefined
    let oldestTime = Infinity
    for (const [key, val] of regexCache) {
      if (val.timestamp < oldestTime) {
        oldestTime = val.timestamp
        oldestKey = key
      }
    }
    if (oldestKey) {
      regexCache.delete(oldestKey)
    }
  }

  const keyPattern = keys
    .map(r => {
      const escaped = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      // 仅在 key 以单词字符开头/结尾时添加 \b，避免破坏以非单词字符
      // (如组件 key 末尾的 `)`) 结尾的 key 匹配
      const leading = /^[a-zA-Z0-9_$]/.test(r) ? '\\b' : ''
      const trailing = /[a-zA-Z0-9_$]$/.test(r) ? '\\b' : ''
      return `(?:"${escaped}"|'${escaped}'|${leading}${escaped}${trailing})`
    })
    .join('|')

  const regex = new RegExp(keyPattern, 'g')
  regexCache.set(cacheKey, { regex, keys, timestamp: Date.now() })
  return regex
}

function formatTemplateCommon({
  temp,
  cachedRoutes,
  cachedFunctions,
  lazy,
  getComponentInfo
}: TemplateFormatParams): string {
  const replacements: Array<{ original: string; value: string }> = []

  for (const [key, value] of cachedRoutes) {
    const info = getComponentInfo(value.componentName, value.path)
    replacements.push({
      original: key,
      value: lazy ? info.lazyComponent! : info.component
    })
  }
  for (const [key, value] of cachedFunctions) {
    replacements.push({ original: key, value })
  }

  if (replacements.length === 0) return temp

  const sorted = replacements.sort(
    (a, b) => b.original.length - a.original.length
  )

  const placeholderMap = new Map<string, string>()
  const originalToPlaceholder = new Map<string, string>()

  for (let i = 0; i < sorted.length; i++) {
    const { original, value } = sorted[i]
    const placeholder = generateUniquePlaceholder(i)
    placeholderMap.set(placeholder, value)
    originalToPlaceholder.set(original, placeholder)
  }

  const regex = getOrCreateRegex(sorted.map(r => r.original))

  const firstPass = temp.replace(regex, match => {
    if (match.startsWith('"') && match.endsWith('"')) {
      const original = match.slice(1, -1)
      return originalToPlaceholder.get(original) || match
    }
    if (match.startsWith("'") && match.endsWith("'")) {
      const original = match.slice(1, -1)
      return originalToPlaceholder.get(original) || match
    }
    return originalToPlaceholder.get(match) || match
  })

  const secondPass = firstPass.replace(
    PLACEHOLDER_REGEX,
    (_, index) =>
      placeholderMap.get(generateUniquePlaceholder(parseInt(index))) || _
  )

  return secondPass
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
  /** 增量模式：true 表示只处理变更文件 */
  incremental?: boolean
  /** 变更文件列表：增量模式下需要处理的文件 */
  changedFiles?: string[]
  /** 是否输出路由生成日志 */
  log?: boolean
}

interface RoutesCache {
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
  cachedConfigImports: Map<string, ConfigImport>
  cachedTopLevelDefs: Set<string>
  fileModTimes: Map<string, number>
  cachedConfigs: Map<string, PageConfigBase>
  lastAccessTime: number
}

const MAX_CACHE_ENTRIES = 10
const routesCacheStore = new Map<string, RoutesCache>()

function getRoutesCache(projectRoot: string): RoutesCache {
  let cache = routesCacheStore.get(projectRoot)
  if (!cache) {
    if (routesCacheStore.size >= MAX_CACHE_ENTRIES) {
      let oldestKey: string | undefined
      let oldestTime = Infinity
      for (const [key, val] of routesCacheStore) {
        if (val.lastAccessTime < oldestTime) {
          oldestTime = val.lastAccessTime
          oldestKey = key
        }
      }
      if (oldestKey) {
        routesCacheStore.delete(oldestKey)
      }
    }
    cache = {
      cachedRoutes: new Map(),
      componentNames: new Set(),
      cachedFunctions: new Map(),
      cachedConfigImports: new Map(),
      cachedTopLevelDefs: new Set(),
      fileModTimes: new Map(),
      cachedConfigs: new Map(),
      lastAccessTime: Date.now()
    }
    routesCacheStore.set(projectRoot, cache)
  } else {
    cache.lastAccessTime = Date.now()
  }
  return cache
}

export function clearRoutesCache(projectRoot?: string): void {
  if (projectRoot) {
    routesCacheStore.delete(projectRoot)
  } else {
    routesCacheStore.clear()
  }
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
  configPattern,
  incremental = false,
  changedFiles = [],
  log = false
}: GenerateRoutesParams) {
  const totalStart = Date.now()
  debug(`Starting route generation${incremental ? ' (incremental)' : ''}`)

  const cache = getRoutesCache(projectRoot)

  const cachedRoutes = cache.cachedRoutes
  const componentNames = cache.componentNames
  const cachedFunctions = cache.cachedFunctions
  const cachedConfigImports = cache.cachedConfigImports
  const cachedTopLevelDefs = cache.cachedTopLevelDefs
  const fileModTimes = cache.fileModTimes

  if (!incremental) {
    cachedRoutes.clear()
    componentNames.clear()
    cachedFunctions.clear()
    cachedConfigImports.clear()
    cachedTopLevelDefs.clear()
    fileModTimes.clear()
    cache.cachedConfigs.clear()
  }

  const pagesDir = normalizePathWithWindows(
    path.relative(projectRoot, resolvedPagesDir)
  )

  const componentPattern = `/**/*.{${config.componentExts.map(ext => ext.slice(1)).join(',')}}`

  const identifier = extractIdentifier(configPattern)

  const sharedCtx: SharedScanContext = {
    projectRoot,
    targetPath: routesPath,
    isTs,
    configPattern,
    identifier,
    componentKeyPrefix: config.componentKey,
    normalizeIndexPath: config.normalizeIndexPath,
    cachedRoutes,
    componentNames,
    cachedFunctions,
    cachedConfigImports,
    cachedTopLevelDefs,
    fileModTimes,
    cachedConfigs: cache.cachedConfigs,
    incremental,
    changedFiles: incremental
      ? new Set(changedFiles.map(normalizePathWithWindows))
      : undefined
  }

  const { pagesComponent, pagesConfig } = scanAllFiles(
    componentPattern,
    configPattern,
    resolvedPagesDir,
    config.filterComponentFiles
      ? (files: string[]) =>
          config.filterComponentFiles!(resolvedPagesDir, files)
      : undefined,
    !config.filterComponentFiles,
    sharedCtx
  )

  const baseRoutes = createBaseRoutes({
    pagesComponent,
    pagesConfig,
    pagesDir,
    isTs,
    keepHome,
    keepRoot,
    config,
    configPattern,
    identifier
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
      configImports: cachedConfigImports,
      topLevelDefs: Array.from(cachedTopLevelDefs)
    }),
    cachedRoutes,
    cachedFunctions,
    lazy
  )

  writeFileSync(routesPath, temp)

  if (!incremental || log) {
    logWithTime(
      `Route generation completed (${cachedRoutes.size} routes)`,
      totalStart
    )
  }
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
