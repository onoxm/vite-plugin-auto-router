/**
 * 路由缓存：按 projectRoot 隔离的多级缓存，LRU 淘汰策略
 * @description 使用 LruMap（MAX_CACHE_ENTRIES=10）管理各 projectRoot 的缓存条目，
 *              命中时自动刷新访问时间，满时淘汰最久未访问条目；
 *              复用 cachedRoutes、componentNames、cachedFunctions 等对象实例以减少 GC 压力
 */

import type { CachedRoute, ConfigImport, PageConfigBase } from './scanner'
import { LruMap } from '../utils'

interface RoutesCache {
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
  cachedConfigImports: Map<string, ConfigImport>
  configImportOwners: Map<string, Set<string>>
  cachedTopLevelDefs: Set<string>
  fileModTimes: Map<string, number>
  cachedConfigs: Map<string, PageConfigBase>
  /** 页面 import 的独立配置模块（绝对路径）；变更时需要重新生成路由 */
  routeConfigModules: Set<string>
  /** 已告警过的内联配置文件（跨增量构建去重，避免 watch / HMR 刷屏） */
  warnedRouteConfigFiles: Set<string>
  /** 已告警过的迁移跳过原因（按配置文件去重） */
  warnedMigrationFiles: Set<string>
}

const MAX_CACHE_ENTRIES = 10
const routesCacheStore = new LruMap<string, RoutesCache>(MAX_CACHE_ENTRIES)

export function getRoutesCache(projectRoot: string): RoutesCache {
  let cache = routesCacheStore.get(projectRoot)
  if (!cache) {
    cache = {
      cachedRoutes: new Map(),
      componentNames: new Set(),
      cachedFunctions: new Map(),
      cachedConfigImports: new Map(),
      configImportOwners: new Map(),
      cachedTopLevelDefs: new Set(),
      fileModTimes: new Map(),
      cachedConfigs: new Map(),
      routeConfigModules: new Set(),
      warnedRouteConfigFiles: new Set(),
      warnedMigrationFiles: new Set()
    }
    routesCacheStore.set(projectRoot, cache)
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
