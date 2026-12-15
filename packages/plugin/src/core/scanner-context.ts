/**
 * 扫描上下文与增量缓存
 * @description 存放 `SharedScanContext`、import 归属登记、缓存恢复/清理，
 *              以及组件/配置两个扫描阶段共用的「并行加载 → 串行处理」骨架。
 *              这里不包含具体扫描逻辑，避免把上下文模块变成第二个 scanner。
 */

import path from 'node:path'
import {
  getRelativePath,
  getRelativeProjectPath,
  normalizePathWithWindows
} from '../utils'
import type { CachedRoute, ConfigImport, PageConfigBase } from './contracts'

/**
 * 扫描缓存仓库
 * @description 按 projectRoot 复用的全部可变容器。`routes-cache.ts` 与
 *              `SharedScanContext` 共用这一份字段清单，避免新增缓存字段时
 *              只改一处导致类型漂移。
 */
export interface ScanCacheStores {
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
  // 使用 Map 实现 O(1) 去重：key = `${source}:${kind}:${name}`
  cachedConfigImports: Map<string, ConfigImport>
  // 收集所有配置文件中的顶层函数/变量定义，用于注入到生成的路由文件中
  cachedTopLevelDefs: Set<string>
  // 文件修改时间缓存：用于增量更新判断
  fileModTimes: Map<string, number>
  // 配置文件缓存：key = 配置文件相对项目路径，用于增量恢复
  cachedConfigs: Map<string, PageConfigBase>
  // import 归属索引：key 与 cachedConfigImports 相同，value 为引用它的配置文件相对路径集合；
  // 配置文件删除/重解析时据此清理不再被任何文件引用的 import 条目
  configImportOwners?: Map<string, Set<string>>
  // 已经告警过的内联配置形状问题（按文件去重，避免 watch / HMR 刷屏）
  warnedRouteConfigFiles?: Set<string>
  /** 已经告警过的迁移跳过原因（按配置文件去重） */
  warnedMigrationFiles?: Set<string>
  /**
   * 已经告警过的旧布局文件名 `__layout__`（按文件去重）
   * @description 旧名在 0.13 弃用、1.0 移除；watch / HMR 会反复扫描，故只提示一次
   */
  warnedLegacyLayoutFiles?: Set<string>
  /**
   * 已经提示过的独立配置文件 `*.config.*`（按文件去重）
   * @description 独立配置在 1.0 移除；每个文件只提示一次，watch / HMR 不刷屏
   */
  warnedStandaloneConfigFiles?: Set<string>
  /**
   * 页面通过 import 引用的独立配置模块（绝对路径）
   * @description 构建期字段来自这些文件；它们变更时必须重新生成路由
   */
  routeConfigModules: Set<string>
}

export interface SharedScanContext extends ScanCacheStores {
  projectRoot: string
  targetPath: string
  isTs: boolean
  configPattern: string
  /**
   * 是否保留 `__root__` 为普通路由
   * @description `keepRoot: true` 时迁移不能把 `__root__` 重命名为根 `+layout`
   */
  keepRoot?: boolean
  /**
   * 页面内联配置的导出名（已解析）
   * @description `null` / `undefined` 表示开关关闭：页面文件不参与配置提取，
   *              生成结果与没有该功能时逐字节一致
   */
  routeConfigName?: string | null
  /** 预计算的 identifier，避免重复调用 extractIdentifier */
  identifier?: string
  componentKeyPrefix: string
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  // 增量模式：true 表示只处理变更文件
  incremental?: boolean
  // 变更文件列表：增量模式下需要处理的文件
  changedFiles?: Set<string>
  /**
   * 自动迁移 `*.config.*` → 页面内联 `routeConfig`
   * @description 仅当 `routeConfig` 同时开启时生效；不能无损内联的文件会
   *              跳过并告警（见 `migrate-config.ts`）
   */
  migrateConfig?: import('./migrate-config').ResolvedMigrateConfig
}

/**
 * 统一的 import 添加函数：处理路径别名、规范化、去重
 * 避免了在多个地方重复实现去重逻辑
 * @param ownerFile 归属的配置文件相对项目路径（可选，用于删除/重解析时的归属追踪）
 */
export function addConfigImport(
  ctx: SharedScanContext,
  imp: Omit<ConfigImport, 'source'> & { source: string },
  configDir: string,
  ownerFile?: string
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
  const normalized = normalizePathWithWindows(source)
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

  // 记录 import 归属，供配置文件删除/重解析时清理无主 import
  if (ctx.configImportOwners && ownerFile) {
    let owners = ctx.configImportOwners.get(key)
    if (!owners) {
      owners = new Set()
      ctx.configImportOwners.set(key, owners)
    }
    owners.add(ownerFile)
  }
}

/** 清理集合 / Map 中带指定前缀的 key（配置文件重解析或删除时用） */
function deleteKeysWithPrefix(
  collection: {
    keys(): IterableIterator<string>
    delete(key: string): unknown
  },
  prefix: string
): void {
  const doomed: string[] = []
  for (const key of collection.keys()) {
    if (key.startsWith(prefix)) doomed.push(key)
  }
  for (const key of doomed) collection.delete(key)
}

/** 清理指定配置文件在缓存中的所有旧条目，防止增量更新后陈旧的顶层定义残留 */
export function clearConfigFileCache(
  ctx: SharedScanContext,
  relativeProjectPath: string
): void {
  ctx.cachedConfigs.delete(relativeProjectPath)

  // 顶层定义与函数体都以 `${配置文件相对路径}-topLevel-` 为前缀，
  // 原先两段「按前缀收集再删」各写一遍，合并为一处实现
  const prefix = `${relativeProjectPath}-topLevel-`
  deleteKeysWithPrefix(ctx.cachedTopLevelDefs, prefix)
  deleteKeysWithPrefix(ctx.cachedFunctions, prefix)

  // 清理该文件名下的 import 归属；无其他文件引用时一并删除 import 条目，
  // 否则残留的 import 语句会指向可能已不存在的模块
  if (ctx.configImportOwners) {
    const importKeysToRemove: string[] = []
    for (const [key, owners] of ctx.configImportOwners) {
      if (owners.delete(relativeProjectPath) && owners.size === 0) {
        importKeysToRemove.push(key)
      }
    }
    for (const key of importKeysToRemove) {
      ctx.configImportOwners.delete(key)
      ctx.cachedConfigImports.delete(key)
    }
  }
}

/**
 * 组件占位 key：`<前缀>(<相对目标路径>)`
 * @description 这是**跨模块的隐式契约**，不能各写一份：
 *              - `core/template-formatter.ts` 会把 key 整体转义后拼进替换正则，其
 *                `\b` 边界判定专门避开了「key 末尾是 `)`」这一形态（见该文件注释）；
 *              - `core/preview.ts` 用 `route[componentKey]` 反查 `cachedRoutes`；
 *              - `core/routes-builder.ts` 把同一个字符串写进路由对象的组件字段。
 *              三处手写拼装曾各写一份，改格式时要靠全局搜索才敢动，故收敛到这里。
 */
export const makeComponentKey = (
  componentKeyPrefix: string,
  relativeTargetPath: string
): string => `${componentKeyPrefix}(${relativeTargetPath})`

/** 从缓存移除组件文件的路由条目（文件被删除或不再匹配路由条件时调用） */
export function removeComponentFromCache(
  ctx: SharedScanContext,
  filePath: string
): void {
  const relativeTargetPath = normalizePathWithWindows(
    getRelativePath(ctx.targetPath, filePath)
  )
  const key = makeComponentKey(ctx.componentKeyPrefix, relativeTargetPath)
  const cached = ctx.cachedRoutes.get(key)
  if (cached) {
    ctx.componentNames.delete(cached.componentName)
    ctx.cachedRoutes.delete(key)
  }
}

/** 从缓存恢复组件文件的路由条目（增量模式下跳过未变更/未修改文件时复用） */
export function restoreComponentFromCache(
  ctx: SharedScanContext,
  filePath: string,
  pagesComponent: Record<string, string>
): void {
  const relativeTargetPath = normalizePathWithWindows(
    getRelativePath(ctx.targetPath, filePath)
  )
  const key = makeComponentKey(ctx.componentKeyPrefix, relativeTargetPath)
  if (ctx.cachedRoutes.has(key)) {
    const relativeProjectPath = getRelativeProjectPath(
      filePath,
      ctx.projectRoot
    )
    const normalizedPath = ctx.normalizeIndexPath(relativeProjectPath, ctx.isTs)
    pagesComponent[`/${normalizedPath}`] = key
  }
}

/** 从缓存恢复配置文件的路由条目（增量模式下跳过未变更/未修改文件时复用） */
export function restoreConfigFromCache(
  ctx: SharedScanContext,
  filePath: string,
  pagesConfig: Record<string, PageConfigBase>
): void {
  const relativeProjectPath = getRelativeProjectPath(filePath, ctx.projectRoot)
  const configKey = `/${relativeProjectPath}`
  const cachedConfig = ctx.cachedConfigs.get(relativeProjectPath)
  if (cachedConfig) {
    pagesConfig[configKey] = cachedConfig
  }
}

/**
 * 从缓存恢复页面内联配置
 * @description key 必须与 `applyInlineConfig` 写入时一致（index 归一路径），
 *              否则增量重建会丢掉未变更页面的配置
 */
export function restoreInlineConfigFromCache(
  ctx: SharedScanContext,
  filePath: string,
  pagesConfig: Record<string, PageConfigBase>
): void {
  const relativeProjectPath = getRelativeProjectPath(filePath, ctx.projectRoot)
  const cachedConfig = ctx.cachedConfigs.get(relativeProjectPath)
  if (cachedConfig) {
    pagesConfig[`/${ctx.normalizeIndexPath(relativeProjectPath, ctx.isTs)}`] =
      cachedConfig
  }
}

/** 增量第一道闸：既不在本次变更列表、又有 mtime 记录 ⇒ 直接复用缓存（连 stat 都跳过） */
function canReuseFromCache(ctx: SharedScanContext, filePath: string): boolean {
  return Boolean(
    ctx.incremental &&
    ctx.changedFiles &&
    !ctx.changedFiles.has(filePath) &&
    ctx.fileModTimes.has(filePath)
  )
}

/** 增量第二道闸：拿到 mtime 后复核，文件未比上次处理时更新 ⇒ 复用缓存 */
function canReuseByMtime(
  ctx: SharedScanContext,
  filePath: string,
  mtime: number
): boolean {
  if (!ctx.incremental) return false
  const cachedMtime = ctx.fileModTimes.get(filePath)
  return cachedMtime !== undefined && cachedMtime >= mtime
}

/**
 * 「并行加载 → 串行处理」的文件遍历骨架，带两道增量缓存闸
 * @description 组件阶段与配置阶段原先各写一份同样的三段式（阶段1 缓存命中即恢复 →
 *              阶段2 `Promise.all` 并行 stat/读取 → 阶段3 串行逐个处理并复核 mtime），
 *              差异只在「跳过条件 / 恢复动作 / 加载内容 / 处理逻辑」四处，收敛到这里的
 *              回调参数上；两处共用的是**顺序与闸门语义**，这正是容易改歪的部分。
 *              ⚠️ 串行处理必须严格按输入顺序：组件名唯一化（`_1` 之类后缀）的归属取决于
 *              处理顺序，顺序一变产物就出现无意义差异（见 P5-5）。
 */
export async function forEachFileIncremental<T>(
  ctx: SharedScanContext,
  files: readonly string[],
  options: {
    /** 额外跳过条件（组件阶段用它排除配置文件） */
    skip?: (filePath: string) => boolean
    /** 命中第一道闸时的恢复动作 */
    restoreFromCache: (filePath: string) => void
    /** 并行阶段：stat 取 mtime，并按需读取 / 解析 */
    load: (filePath: string) => Promise<{ mtime: number; payload: T }>
    /** 串行阶段：处理未命中缓存的条目 */
    apply: (filePath: string, payload: T) => void
  }
): Promise<void> {
  const pending: string[] = []
  for (const filePath of files) {
    if (options.skip?.(filePath)) continue
    if (canReuseFromCache(ctx, filePath)) {
      options.restoreFromCache(filePath)
      continue
    }
    pending.push(filePath)
  }

  const loaded = await Promise.all(pending.map(options.load))

  for (let i = 0; i < pending.length; i++) {
    const filePath = pending[i]
    const { mtime, payload } = loaded[i]

    if (canReuseByMtime(ctx, filePath, mtime)) {
      options.restoreFromCache(filePath)
      continue
    }

    ctx.fileModTimes.set(filePath, mtime)
    options.apply(filePath, payload)
  }
}
