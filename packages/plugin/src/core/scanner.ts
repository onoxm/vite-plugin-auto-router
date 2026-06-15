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

export interface PageConfigBase {
  type?: 'single' | 'wrap'
  replacePath?: string
  [key: string]: unknown
}

export interface CachedRoute {
  path: string
  componentName: string
}

export type PageConfig = Partial<Omit<PageConfigBase, 'children'>>

export interface FileHandlerConfig {
  componentExts: string[]
  configExts: string[]
  indexFileSuffix: string
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  componentKeyPrefix: string
}

interface ScanResult<T = unknown> {
  components: Record<string, T>
  configs: Record<string, PageConfigBase>
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
}

interface ScanOptions {
  resolvedPagesDir: string
  projectRoot: string
  targetPath: string
  isTs?: boolean
  extensions?: string[]
}

interface SharedScanContext {
  projectRoot: string
  targetPath: string
  isTs: boolean
  configPattern: string
  componentKeyPrefix: string
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
}

function processComponentFile(
  filePath: string,
  routesMap: Record<string, string>,
  ctx: SharedScanContext
) {
  const relativeProjectPath = getRelativeProjectPath(filePath, ctx.projectRoot)
  const normalizedPath = ctx.normalizeIndexPath(relativeProjectPath, ctx.isTs)
  const relativeTargetPath = normalizePathWithWindows(
    getRelativePath(ctx.targetPath, filePath)
  )

  const baseComponentName = generateComponentName(relativeTargetPath)
  const componentName = generateUniqueComponentName(
    baseComponentName,
    ctx.componentNames
  )
  const key = `${ctx.componentKeyPrefix}(${relativeTargetPath})`

  routesMap[`/${normalizedPath}`] = key
  ctx.cachedRoutes.set(key, {
    path: relativeTargetPath,
    componentName
  })
}

function processConfigFile(
  filePath: string,
  configsMap: Record<string, PageConfigBase>,
  ctx: SharedScanContext
) {
  const relativeProjectPath = getRelativeProjectPath(filePath, ctx.projectRoot)
  const content = getDefaultExportContent(filePath)
  if (content && typeof content === 'object') {
    configsMap[`/${relativeProjectPath}`] = formatFunction(
      relativeProjectPath,
      content,
      ctx.cachedFunctions
    )
  }
}

function collectFiles(
  pageRule: string,
  pageDir: string,
  filterFiles?: (files: string[]) => string[],
  shouldCheckDefaultExport?: boolean
): string[] {
  const normalizedPattern = pageRule.replace(/^\/+/, '')
  let files = globSync(normalizedPattern, pageDir)

  if (filterFiles) {
    files = filterFiles(files)
  } else if (shouldCheckDefaultExport) {
    files = files.filter(hasDefaultExport)
  }

  return files
}

/**
 * 扫描组件源文件，生成路由 key → 组件占位符的映射
 */
export function scanComponentFiles(
  pageRule: string,
  pageDir: string,
  filterFiles: ((files: string[]) => string[]) | undefined,
  skipDefaultExportCheck: boolean,
  ctx: SharedScanContext
): Record<string, string> {
  const result: Record<string, string> = {}
  const files = collectFiles(
    pageRule,
    pageDir,
    filterFiles,
    !skipDefaultExportCheck
  )
  const identifier = extractIdentifier(ctx.configPattern)

  for (const filePath of files) {
    if (filePath.includes(identifier)) continue
    processComponentFile(filePath, result, ctx)
  }

  return result
}

/**
 * 扫描配置文件，生成路由 key → 配置对象的映射
 */
export function scanConfigFiles(
  pageRule: string,
  pageDir: string,
  ctx: SharedScanContext
): Record<string, PageConfigBase> {
  const result: Record<string, PageConfigBase> = {}
  const files = collectFiles(pageRule, pageDir, undefined, true)

  for (const filePath of files) {
    processConfigFile(filePath, result, ctx)
  }

  return result
}

/**
 * 兼容旧 API：通过单一函数同时扫描组件和配置文件
 * @deprecated 请优先使用 scanComponentFiles / scanConfigFiles
 */
export function formatPagePath<T>(options: {
  pageRule: string
  pageDir: string
  projectRoot: string
  targetPath: string
  type: 'component' | 'config'
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
  isTs: boolean
  configPattern: string
  componentKeyPrefix: string
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  filterFiles?: (files: string[]) => string[]
  skipDefaultExportCheck?: boolean
}): Record<string, T> | Record<string, PageConfigBase> {
  const ctx: SharedScanContext = {
    projectRoot: options.projectRoot,
    targetPath: options.targetPath,
    isTs: options.isTs,
    configPattern: options.configPattern,
    componentKeyPrefix: options.componentKeyPrefix,
    normalizeIndexPath: options.normalizeIndexPath,
    cachedRoutes: options.cachedRoutes,
    componentNames: options.componentNames,
    cachedFunctions: options.cachedFunctions
  }

  if (options.type === 'component') {
    return scanComponentFiles(
      options.pageRule,
      options.pageDir,
      options.filterFiles,
      options.skipDefaultExportCheck ?? false,
      ctx
    ) as unknown as Record<string, T>
  }

  return scanConfigFiles(options.pageRule, options.pageDir, ctx)
}

/**
 * 创建一个基于配置驱动的扫描器
 */
export function createScanner<T>(handlerConfig: FileHandlerConfig) {
  return function scan(
    options: ScanOptions & { configPattern: string },
    filterFiles?: (files: string[]) => string[]
  ): ScanResult<T> {
    const {
      resolvedPagesDir,
      projectRoot,
      targetPath,
      isTs = false,
      configPattern
    } = options

    const cachedRoutes: Map<string, CachedRoute> = new Map()
    const componentNames: Set<string> = new Set()
    const cachedFunctions: Map<string, string> = new Map()

    const ctx: SharedScanContext = {
      projectRoot,
      targetPath,
      isTs,
      configPattern,
      componentKeyPrefix: handlerConfig.componentKeyPrefix,
      normalizeIndexPath: handlerConfig.normalizeIndexPath,
      cachedRoutes,
      componentNames,
      cachedFunctions
    }

    const pagesComponent = scanComponentFiles(
      `/**/*.{${handlerConfig.componentExts.join(',')}}`,
      resolvedPagesDir,
      filterFiles,
      !filterFiles,
      ctx
    ) as unknown as Record<string, T>

    const pagesConfig = scanConfigFiles(configPattern, resolvedPagesDir, ctx)

    return {
      components: pagesComponent,
      configs: pagesConfig,
      cachedRoutes,
      componentNames,
      cachedFunctions
    }
  }
}
