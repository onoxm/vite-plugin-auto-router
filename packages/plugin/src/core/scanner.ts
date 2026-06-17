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
  cachedConfigImports: Array<{
    name: string
    source: string
    kind: 'default' | 'named' | 'namespace'
    exported?: string
  }>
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
    // 提取 import 信息，转换路径后存入 ctx
    const imports = (
      content as unknown as {
        _imports?: Array<{
          name: string
          source: string
          kind: 'default' | 'named' | 'namespace'
          exported?: string
        }>
      }
    )._imports
    if (Array.isArray(imports) && imports.length > 0) {
      const configDir = path.dirname(filePath)
      const targetDir = path.dirname(ctx.targetPath)
      for (const imp of imports) {
        // 跳过 defineConfig - 生成的路由文件本身已经定义了这个函数
        if (imp.name === 'defineConfig') continue
        // 处理路径别名 @/ → src/
        let source = imp.source
        if (source.startsWith('@/')) {
          const srcDir = path.resolve(ctx.projectRoot, 'src')
          const absPath = path.resolve(srcDir, source.slice(2))
          source = path.relative(targetDir, absPath)
        } else {
          const resolvedSource = path.resolve(configDir, source)
          source = path.relative(targetDir, resolvedSource)
        }
        // 转换为 POSIX 风格并确保以 ./ 或 ../ 开头
        let normalized = source.replace(/\\/g, '/')
        if (!normalized.startsWith('.') && !normalized.startsWith('/')) {
          normalized = './' + normalized
        }
        // 去重：检查同名 + 同 source 的 import 是否已经存在
        const exists = ctx.cachedConfigImports.some(
          existing =>
            existing.name === imp.name && existing.source === normalized
        )
        if (!exists) {
          ctx.cachedConfigImports.push({
            name: imp.name,
            source: normalized,
            kind: imp.kind,
            exported: imp.exported
          })
        }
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
