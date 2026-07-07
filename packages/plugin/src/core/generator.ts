/**
 * 路由生成器主流程
 * @description 执行完整的路由生成流程：扫描 → 解析 → 构建 → 写入
 *              模板格式化逻辑在 ./template-formatter.ts 中
 *              路由缓存在 ./routes-cache.ts 中
 *              框架适配器在 ./framework-adapters.ts 中
 */

import path from 'node:path'
import {
  debug,
  extractIdentifier,
  logWithTime,
  normalizePathWithWindows,
  writeFile
} from '../utils'
import type { GeneratorConfig } from './framework-adapters'
import { formatRoutesPreview, logRoutesPreview } from './preview'
import { createBaseRoutes, formatRoutes, replacePaths } from './routes-builder'
import { getRoutesCache } from './routes-cache'
import type { SharedScanContext } from './scanner'
import { scanAllFiles } from './scanner'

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
  /** 预览模式：true 表示只输出路由结构到控制台，不写入文件 */
  dryRun?: boolean
}

/**
 * 生成路由文件核心函数
 * @description 执行完整的路由生成流程：扫描 → 解析 → 构建 → 写入
 *              传入 pages 目录的绝对路径（resolvedPagesDir）和项目根目录，
 *              相对路径在内部自动派生
 */
export async function generateRoutes({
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
  log = false,
  dryRun = false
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

  const { pagesComponent, pagesConfig } = await scanAllFiles(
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

  if (dryRun) {
    const preview = formatRoutesPreview(formattedRoutes, config, {
      cachedRoutes,
      cachedConfigImports,
      routesPath
    })
    logRoutesPreview(preview)
    return
  }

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

  await writeFile(routesPath, temp)

  if (!incremental || log) {
    logWithTime(
      `Route generation completed (${cachedRoutes.size} routes)`,
      totalStart
    )
  }
}
