/**
 * 路由缓存：按 projectRoot 隔离的多级缓存，LRU 淘汰策略
 * @description MAX_CACHE_ENTRIES=10，缓存满时淘汰最久未访问条目；
 *              复用 cachedRoutes、componentNames、cachedFunctions 等对象实例以减少 GC 压力
 */

import type { CachedRoute, ConfigImport, PageConfigBase } from './scanner'

interface RoutesCache {
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
  cachedConfigImports: Map<string, ConfigImport>
  cachedTopLevelDefs: Set<string>
  fileModTimes: Map<string, number>
  cachedConfigs: Map<string, PageConfigBase>
  lastAccessTime: number
}

const MAX_CACHE_ENTRIES = 10
const routesCacheStore = new Map<string, RoutesCache>()

export function getRoutesCache(projectRoot: string): RoutesCache {
  let cache = routesCacheStore.get(projectRoot)
  if (!cache) {
    if (routesCacheStore.size >= MAX_CACHE_ENTRIES) {
      let oldestKey: string | undefined
      let oldestTime = Infinity
      for (const [key, val] of routesCacheStore) {
        if (val.lastAccessTime < oldestTime) {
          oldestTime = val.lastAccessTime
          oldestKey = key
        }
      }
      if (oldestKey) {
        routesCacheStore.delete(oldestKey)
      }
    }
    cache = {
      cachedRoutes: new Map(),
      componentNames: new Set(),
      cachedFunctions: new Map(),
      cachedConfigImports: new Map(),
      cachedTopLevelDefs: new Set(),
      fileModTimes: new Map(),
      cachedConfigs: new Map(),
      lastAccessTime: Date.now()
    }
    routesCacheStore.set(projectRoot, cache)
  } else {
    cache.lastAccessTime = Date.now()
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
