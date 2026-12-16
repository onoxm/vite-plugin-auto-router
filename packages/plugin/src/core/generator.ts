/**
 * 路由生成器主流程
 * @description 执行完整的路由生成流程：扫描 → 解析 → 构建 → 输出（通过回调返回生成代码）
 *              模板格式化逻辑在 ./template-formatter.ts 中
 *              路由缓存在 ./routes-cache.ts 中
 *              框架适配器在 ./framework-adapters.ts 中
 */

import path from 'node:path'
import {
  debug,
  extractIdentifier,
  type LogMode,
  logWithTime,
  normalizePathWithWindows,
  toRelativeSpecifier
} from '../utils'
import { code } from '../utils/code-fragment'
import type { GeneratorConfig } from './framework-adapters'
import {
  formatRoutesJson,
  formatRoutesPreview,
  logRoutesJson,
  logRoutesPreview
} from './preview'
import {
  createBaseRoutes,
  formatRoutes,
  type RouteObject
} from './routes-builder'
import { getRoutesCache } from './routes-cache'
import type { CachedRoute, ConfigImport, PageConfigBase } from './contracts'
import type { SharedScanContext } from './scanner-context'
import { scanAllFiles } from './scanner'
// replacePaths 直引真实归属模块：routes-builder 的转发层已删除（见其文件头注释）
import { replacePaths, stripInternalFields } from './route-transforms'
import {
  normalizeMigrateConfig,
  type MigrateConfigSetting
} from './migrate-config'

/**
 * 两个生成入口共用的可选参数
 * @description `generateRoutesTemplate`（对外的模板入口）与内部的 `generateRoutes`
 *              都原样透传这几个字段，故收敛为唯一声明点 —— 否则字段与 JSDoc 各写两份，
 *              改一处漏一处。声明在生成模块内：调用方向是 `generate-routes-file → generator`，
 *              反向继承不会成环。
 */
export interface GenerateRoutesCommonParams {
  /** 增量模式：true 表示只处理变更文件 */
  incremental?: boolean
  /** 变更文件列表：增量模式下需要处理的文件 */
  changedFiles?: string[]
  /** 输出路由树形结构（'tree'）或机器可读 JSON（'json'）到控制台 */
  log?: LogMode
  /** 生成代码的回调（虚拟模块模式下把源码交回调用方） */
  onCodeGenerated?: (code: string) => void
}

export interface GenerateRoutesParams extends GenerateRoutesCommonParams {
  resolvedPagesDir: string
  projectRoot: string
  routesPath: string
  lazy: boolean
  isTs: boolean
  keepHome: boolean
  keepRoot: boolean
  config: GeneratorConfig
  configPattern: string
  /**
   * 页面内联配置的导出名（已解析）；`null` / 省略表示关闭
   * @description 由入口的 `routeConfig` 选项经 `resolveRouteConfigExportName` 解析后传入
   */
  routeConfigName?: string | null
  /**
   * 自动把 `*.config.*` 迁移为页面内联 `routeConfig`
   * @description 未开启 `routeConfigName` 时只重命名旧布局名（`__layout__` / 根 `__root__`），
   *              不内联独立配置；开启后才能把 `*.config.*` 搬进页面。
   *              不能无损内联的文件会跳过并告警；支持 `'dry-run'` 与
   *              `{ configPattern, dryRun }` 形态
   */
  migrateConfig?: MigrateConfigSetting
}

/**
 * 单轮生成的产物
 * @description 取代「onCodeGenerated 只回传 code、其余数据随生成函数一起丢弃」的旧出口。
 *              0.12.x 的 `preset` 元信息与 0.13.x 的浏览器快照都需要路由树与配置，
 *              故一次性把所需数据全部回传（见 roadmap「版本关系与前置项」）。
 *              ⚠️ 三张 Map 是生成缓存的**实时引用**，下次生成会清理/复用；需要跨生成
 *              保存的消费方应先经 `buildRouteSnapshot` 固化成快照，或自行复制。
 */
export interface GenerateRoutesOutput {
  /** 本轮生成的路由模块源码 */
  code: string
  /**
   * 本轮最终路由树
   * @description 与交给模板的一致，但**保留** `groupChain` / `layoutChain` / `isLayout`
   *              等内部标注 —— 浏览器快照（0.13.x）要靠它们标注分组与布局节点。
   */
  routes: RouteObject[]
  /** 本轮使用的框架适配器配置 */
  config: GeneratorConfig
  /** 组件占位 key → 组件信息（组件名、来源路径） */
  cachedRoutes: Map<string, CachedRoute>
  /** 配置导入表 */
  cachedConfigImports: Map<string, ConfigImport>
  /** 配置文件内容（key = 配置文件相对项目路径） */
  cachedConfigs: Map<string, PageConfigBase>
  /**
   * 页面 import 的独立配置模块（绝对路径）
   * @description 由扫描阶段填充；HMR 据此把模块变更升级为重新生成路由
   */
  routeConfigModules: Set<string>
}

/**
 * 生成路由文件核心函数
 * @description 执行完整的路由生成流程：扫描 → 解析 → 构建 → 输出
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
  routeConfigName = null,
  migrateConfig,
  incremental = false,
  changedFiles = [],
  log = false,
  onCodeGenerated
}: GenerateRoutesParams): Promise<GenerateRoutesOutput> {
  const totalStart = Date.now()
  debug(`Starting route generation${incremental ? ' (incremental)' : ''}`)

  const cache = getRoutesCache(projectRoot)

  const cachedRoutes = cache.cachedRoutes
  const componentNames = cache.componentNames
  const cachedFunctions = cache.cachedFunctions
  const cachedConfigImports = cache.cachedConfigImports
  const configImportOwners = (cache.configImportOwners ??= new Map())
  const cachedTopLevelDefs = cache.cachedTopLevelDefs
  const fileModTimes = cache.fileModTimes
  const warnedRouteConfigFiles = (cache.warnedRouteConfigFiles ??= new Set())
  const warnedMigrationFiles = (cache.warnedMigrationFiles ??= new Set())
  const warnedLegacyLayoutFiles = (cache.warnedLegacyLayoutFiles ??= new Set())
  const warnedStandaloneConfigFiles = (cache.warnedStandaloneConfigFiles ??=
    new Set())
  const routeConfigModules = cache.routeConfigModules

  if (!incremental) {
    cachedRoutes.clear()
    componentNames.clear()
    cachedFunctions.clear()
    cachedConfigImports.clear()
    configImportOwners.clear()
    cachedTopLevelDefs.clear()
    fileModTimes.clear()
    cache.cachedConfigs.clear()
    warnedRouteConfigFiles.clear()
    warnedMigrationFiles.clear()
    warnedLegacyLayoutFiles.clear()
    warnedStandaloneConfigFiles.clear()
    routeConfigModules.clear()
  }

  const pagesDir = normalizePathWithWindows(
    path.relative(projectRoot, resolvedPagesDir)
  )

  // 组件扩展名按 TS/JS 分别给出，去重后拼成扫描 pattern（Vue 两侧同为 .vue）
  const componentExts = Array.from(new Set(Object.values(config.componentExts)))
  const componentPattern = `/**/*.{${componentExts.map(ext => ext.slice(1)).join(',')}}`

  const identifier = extractIdentifier(configPattern)

  const sharedCtx: SharedScanContext = {
    projectRoot,
    targetPath: routesPath,
    isTs,
    configPattern,
    keepRoot,
    routeConfigName,
    migrateConfig:
      normalizeMigrateConfig(migrateConfig, configPattern) ?? undefined,
    identifier,
    componentKeyPrefix: config.componentKey,
    normalizeIndexPath: config.normalizeIndexPath,
    cachedRoutes,
    componentNames,
    cachedFunctions,
    cachedConfigImports,
    configImportOwners,
    cachedTopLevelDefs,
    fileModTimes,
    cachedConfigs: cache.cachedConfigs,
    warnedRouteConfigFiles,
    warnedMigrationFiles,
    warnedLegacyLayoutFiles,
    warnedStandaloneConfigFiles,
    routeConfigModules,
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

  // lazyMode 是单轮生成的临时标记，先清除上一轮残留：
  // 增量重建时组件条目从缓存复用，若用户已移除 hydrateFallback 配置，
  // 残留的 'router' 标记会让 import/component 列表漏掉该组件，导致生成代码引用未定义标识符
  for (const cached of cachedRoutes.values()) {
    delete cached.lazyMode
  }

  // 后处理：对配置了 hydrateFallback/hydrateFallbackElement 的路由，
  // 将 element 替换为 React Router 的 lazy 属性，并标记 cachedRoutes
  const processedRoutes = applyRouterLazyMode(
    formattedRoutes,
    config.componentKey,
    cachedRoutes
  )

  if (log === 'tree') {
    const preview = formatRoutesPreview(processedRoutes, config, {
      cachedRoutes,
      cachedConfigImports,
      routesPath
    })
    logRoutesPreview(preview)
  } else if (log === 'json') {
    const json = formatRoutesJson(processedRoutes, config, {
      cachedRoutes,
      cachedConfigImports,
      routesPath
    })
    logRoutesJson(json)
  }

  // 预览已经用过 groupChain/layoutChain/isLayout（分组归属与布局节点是调试信息的一部分），
  // 此处才剥离：它们都是内部载体，不属于路由契约，绝不能进入生成代码的对象字面量
  // `name` 由插件识别为路由名，preset 会从 processedRoutes 读取；
  // React Router 的路由对象没有该字段，保留会触发多余属性检查，故只对 React 剥离。
  const outputRoutes = stripInternalFields(
    processedRoutes,
    config.framework === 'react' ? ['name'] : []
  )

  const importList = config.generateImportList(lazy, cachedRoutes)
  const componentList = config.generateComponentList
    ? config.generateComponentList(lazy, cachedRoutes)
    : []

  const temp = config.formatTemplate(
    config.generateTemplate({
      routes: outputRoutes,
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

  onCodeGenerated?.(temp)

  logWithTime(
    `Route generation completed (${cachedRoutes.size} routes)`,
    totalStart
  )

  return {
    code: temp,
    routes: processedRoutes,
    config,
    cachedRoutes,
    cachedConfigImports,
    cachedConfigs: cache.cachedConfigs,
    routeConfigModules
  }
}

/**
 * 将配置了 hydrateFallbackElement / HydrateFallback 的路由从 element 模式
 * 转换为 React Router lazy 模式。
 *
 * 转换规则：
 * - 检测路由对象上是否有 hydrateFallbackElement 或 HydrateFallback 字段
 *   （React Router v7 的两个并行字段，前者接收 ReactNode/JSX 元素，
 *    后者接收 ComponentType/组件引用）
 * - 如果有，将该路由的 element 字段替换为 lazy CodeFragment：
 *     () => import('...').then(m => ({ Component: m.default }))
 * - 同时在 cachedRoutes 中标记 lazyMode='router'，供 importList/componentList 生成时跳过
 *
 * 递归处理 children，因为 formatRoutes 可能将 element 移到子 index 路由上。
 */
function applyRouterLazyMode(
  routes: RouteObject[],
  componentKey: string,
  cachedRoutes: Map<
    string,
    { path: string; componentName: string; lazyMode?: 'router' }
  >
): RouteObject[] {
  return routes.map(route => {
    const hasHydrateFallback =
      'hydrateFallbackElement' in route || 'HydrateFallback' in route

    let newRoute = route

    if (hasHydrateFallback) {
      const elementValue = route[componentKey]
      if (typeof elementValue === 'string') {
        const cached = cachedRoutes.get(elementValue)
        if (cached) {
          // 标记为 router lazy 模式，供 importList/componentList 生成时跳过
          cached.lazyMode = 'router'

          // 删除 element 字段，添加 lazy 字段
          // RouteObject 含 [key: string]: unknown 索引签名，lazy 字段被允许
          const { [componentKey]: _element, children, ...rest } = route
          const next = {
            ...rest,
            lazy: code(
              `() => import('${toRelativeSpecifier(cached.path)}').then(m => ({ Component: m.default }))`
            )
          } as unknown as RouteObject
          if (children) {
            next.children = children as RouteObject[]
          }
          newRoute = next
        }
      }
    }

    // 递归处理 children
    if (newRoute.children) {
      newRoute = {
        ...newRoute,
        children: applyRouterLazyMode(
          newRoute.children,
          componentKey,
          cachedRoutes
        )
      }
    }

    return newRoute
  })
}
