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
