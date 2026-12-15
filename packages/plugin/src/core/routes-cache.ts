/**
 * 路由缓存：按 projectRoot 隔离的多级缓存，LRU 淘汰策略
 * @description 使用 LruMap（MAX_CACHE_ENTRIES=10）管理各 projectRoot 的缓存条目，
 *              命中时自动刷新访问时间，满时淘汰最久未访问条目；
 *              复用 cachedRoutes、componentNames、cachedFunctions 等对象实例以减少 GC 压力
 */

import type { ScanCacheStores } from './scanner-context'
import { LruMap } from '../utils'

const MAX_CACHE_ENTRIES = 10
const routesCacheStore = new LruMap<string, ScanCacheStores>(MAX_CACHE_ENTRIES)

export function getRoutesCache(projectRoot: string): ScanCacheStores {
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
      warnedMigrationFiles: new Set(),
      warnedLegacyLayoutFiles: new Set(),
      warnedStandaloneConfigFiles: new Set()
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
