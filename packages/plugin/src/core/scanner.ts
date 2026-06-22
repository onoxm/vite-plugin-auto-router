import path from 'node:path'
import {
  extractIdentifier,
  formatFunction,
  generateComponentName,
  generateUniqueComponentName,
  getDefaultExportContent,
  getRelativePath,
  getRelativeProjectPath,
  globSync,
  globSyncMulti,
  hasDefaultExport,
  normalizePathWithWindows,
  parsePattern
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

export interface ConfigImport {
  name: string
  source: string
  kind: 'default' | 'named' | 'namespace'
  exported?: string
}

export interface SharedScanContext {
  projectRoot: string
  targetPath: string
  isTs: boolean
  configPattern: string
  componentKeyPrefix: string
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
  // 使用 Map 实现 O(1) 去重：key = `${source}:${kind}:${name}`
  cachedConfigImports: Map<string, ConfigImport>
}

/**
 * 统一的 import 添加函数：处理路径别名、规范化、去重
 * 避免了在多个地方重复实现去重逻辑
 */
export function addConfigImport(
  ctx: SharedScanContext,
  imp: Omit<ConfigImport, 'source'> & { source: string },
  configDir: string
): void {
  // 跳过 defineConfig - 生成的路由文件本身已经定义了这个函数
  if (imp.name === 'defineConfig') return

  // 处理路径别名 @/ → src/
  let source = imp.source
  const targetDir = path.dirname(ctx.targetPath)
  if (source.startsWith('@/')) {
    const srcDir = path.resolve(ctx.projectRoot, 'src')
    const absPath = path.resolve(srcDir, source.slice(2))
    source = path.relative(targetDir, absPath)
  } else {
    const resolvedSource = path.resolve(configDir, source)
    source = path.relative(targetDir, resolvedSource)
  }

  // 转换为 POSIX 风格并确保以 ./ 或 ../ 开头
  const normalized = source.replace(/\\/g, '/')
  const finalSource =
    normalized.startsWith('.') || normalized.startsWith('/')
      ? normalized
      : './' + normalized

  // O(1) 去重
  const key = `${finalSource}:${imp.kind}:${imp.name}`
  if (!ctx.cachedConfigImports.has(key)) {
    ctx.cachedConfigImports.set(key, {
      name: imp.name,
      source: finalSource,
      kind: imp.kind,
      exported: imp.exported
    })
  }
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
    // 提取 import 信息，通过统一的 addConfigImport 函数处理
    const imports = (
      content as unknown as {
        _imports?: ConfigImport[]
      }
    )._imports
    if (Array.isArray(imports) && imports.length > 0) {
      const configDir = path.dirname(filePath)
      for (const imp of imports) {
        addConfigImport(ctx, imp, configDir)
      }
    }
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
  shouldCheckDefaultExport: boolean,
  ctx: SharedScanContext
): Record<string, string> {
  const result: Record<string, string> = {}
  const files = collectFiles(
    pageRule,
    pageDir,
    filterFiles,
    shouldCheckDefaultExport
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
  const files = collectFiles(pageRule, pageDir, undefined, false)

  for (const filePath of files) {
    processConfigFile(filePath, result, ctx)
  }

  return result
}

/**
 * 单次目录遍历，同时收集组件和配置文件。
 * 相比分别调用 scanComponentFiles + scanConfigFiles，
 * 节省了一次完整的 readdirSync 目录树遍历。
 */
export function scanAllFiles(
  componentPattern: string,
  configPattern: string,
  pageDir: string,
  filterComponentFiles: ((files: string[]) => string[]) | undefined,
  shouldCheckDefaultExport: boolean,
  ctx: SharedScanContext
): {
  pagesComponent: Record<string, string>
  pagesConfig: Record<string, PageConfigBase>
} {
  const componentExts = parsePattern(componentPattern).extensions
  const configExts = parsePattern(configPattern).extensions

  // 单次遍历同时收集
  const { componentFiles, configFiles } = globSyncMulti(pageDir, {
    componentFiles: componentExts,
    configFiles: configExts
  })

  // 对组件文件应用用户自定义过滤或 hasDefaultExport 预检
  let filteredComponentFiles = componentFiles
  if (filterComponentFiles) {
    filteredComponentFiles = filterComponentFiles(filteredComponentFiles)
  } else if (shouldCheckDefaultExport) {
    filteredComponentFiles = filteredComponentFiles.filter(hasDefaultExport)
  }

  // 处理组件文件
  const pagesComponent: Record<string, string> = {}
  const identifier = extractIdentifier(configPattern)
  for (const filePath of filteredComponentFiles) {
    if (filePath.includes(identifier)) continue
    processComponentFile(filePath, pagesComponent, ctx)
  }

  // 处理配置文件
  const pagesConfig: Record<string, PageConfigBase> = {}
  for (const filePath of configFiles) {
    processConfigFile(filePath, pagesConfig, ctx)
  }

  return { pagesComponent, pagesConfig }
}
