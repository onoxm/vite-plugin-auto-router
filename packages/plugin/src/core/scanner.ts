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

export interface RouteConfig {
  path?: string
  lazy?: boolean
  keepHome?: boolean
  keepRoot?: boolean
  isTs?: boolean
}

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

export interface ScanResult<T = unknown> {
  components: Record<string, T>
  configs: Record<string, PageConfigBase>
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
}

export interface ScanOptions {
  pagesDir: string
  resolvedPagesDir: string
  projectRoot: string
  targetPath: string
  isTs?: boolean
  extensions?: string[]
}

export interface ProcessComponentFileOptions {
  filePath: string
  projectRoot: string
  targetPath: string
  routesMap: Record<string, string>
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  isTs: boolean
  componentKeyPrefix: string
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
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
  isTs: boolean
  configPattern: string
  componentKeyPrefix: string
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  filterFiles?: (files: string[]) => string[]
  skipDefaultExportCheck?: boolean
}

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
    isTs,
    componentKeyPrefix,
    normalizeIndexPath
  } = options

  const relativeProjectPath = getRelativeProjectPath(filePath, projectRoot)
  const normalizedPath = normalizeIndexPath(relativeProjectPath, isTs)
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
    isTs,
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
        isTs,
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

export interface FileHandlerConfig {
  componentExts: string[]
  configExts: string[]
  indexFileSuffix: string
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  componentKeyPrefix: string
}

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

    const pagesComponent = formatPagePath<T>({
      pageRule: `/**/*.{${handlerConfig.componentExts.join(',')}}`,
      pageDir: resolvedPagesDir,
      projectRoot,
      targetPath,
      type: 'component',
      cachedRoutes,
      componentNames,
      cachedFunctions,
      isTs,
      configPattern,
      componentKeyPrefix: handlerConfig.componentKeyPrefix,
      normalizeIndexPath: handlerConfig.normalizeIndexPath,
      filterFiles,
      skipDefaultExportCheck: !!filterFiles
    }) as Record<string, T>

    const pagesConfig = formatPagePath({
      pageRule: configPattern,
      pageDir: resolvedPagesDir,
      projectRoot,
      targetPath,
      type: 'config',
      cachedRoutes,
      componentNames,
      cachedFunctions,
      isTs,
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
