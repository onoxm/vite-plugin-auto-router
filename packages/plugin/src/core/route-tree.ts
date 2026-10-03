/**
 * 路由树构建与格式化
 * @description 将扁平路由数组构建为嵌套树结构，并处理 root/home/404 特殊路由。
 *              类型（RouteObject/FrameworkConfig）通过 type-only import 引自 ./routes-builder，
 *              运行时不产生反向依赖，依赖图保持单向：routes-builder → route-tree。
 */

import { findDuplicateProperty } from '../utils'
import { cleanIsRoot, removeEmptyChildren } from './route-transforms'
import type { FrameworkConfig, RouteObject } from './routes-builder'

// ============================================================================
// 构建路由树（扁平路由 → 嵌套路由）
// ============================================================================

const processSingleRoute = (
  route: RouteObject,
  config: FrameworkConfig
): RouteObject => {
  const indexKey = config.indexKey
  const indexValue = config.indexValue

  if (route[indexKey] === indexValue) {
    return route
  }

  if (route.type !== 'wrap') {
    const { path: routePath, children, replacePath, ...extraProps } = route
    const hasIndexContent = Object.keys(extraProps).length > 0

    if (hasIndexContent) {
      const indexRoute: RouteObject = {
        path: '',
        [indexKey]: indexValue,
        ...extraProps
      }

      return {
        path: routePath,
        ...(replacePath ? { replacePath } : {}),
        children: [
          indexRoute,
          ...(children ?? []).map((child: RouteObject) =>
            processSingleRoute(child, config)
          )
        ]
      }
    }
  }

  if (route.children) {
    return {
      ...route,
      children: route.children.map((child: RouteObject) =>
        processSingleRoute(child, config)
      )
    }
  }

  return route
}

const buildTreeStructure = (routes: RouteObject[]): RouteObject[] => {
  const routeMap = new Map<string, RouteObject>()
  const rootRoutes: RouteObject[] = []
  const pathPartsCache = new Map<string, string[]>()

  const getPathParts = (pathStr: string): string[] => {
    let parts = pathPartsCache.get(pathStr)
    if (parts === undefined) {
      parts = pathStr === '/' ? [] : pathStr.split('/').filter(Boolean)
      pathPartsCache.set(pathStr, parts)
    }
    return parts
  }

  const sortedRoutes = routes
    .slice()
    .sort((a, b) => (a.path ?? '').length - (b.path ?? '').length)

  for (const route of sortedRoutes) {
    // index 路由可能没有 path（React 的 `{ index: true, element }`），统一按空串处理
    const routePath = route.path ?? ''
    const pathParts = getPathParts(routePath)
    const currentRoute = { ...route, children: [] }
    routeMap.set(routePath, currentRoute)

    if (pathParts.length <= 1) {
      rootRoutes.push(currentRoute)
      continue
    }

    const parentPath = '/' + pathParts.slice(0, -1).join('/')
    const parentRoute = routeMap.get(parentPath)

    if (parentRoute) {
      currentRoute.path = pathParts[pathParts.length - 1]
      parentRoute.children!.push(currentRoute)
    } else {
      rootRoutes.push(currentRoute)
    }
  }

  return rootRoutes
}

export const buildRouteTree = (
  routes: RouteObject[],
  config: FrameworkConfig
): RouteObject[] => {
  const treeStructure = buildTreeStructure(routes)
  return treeStructure.map(route => processSingleRoute(route, config))
}

// ============================================================================
// 路由处理管道 & Root 路由特殊处理
// ============================================================================

const processRoute = (
  route: RouteObject,
  config: FrameworkConfig
): RouteObject => cleanIsRoot(removeEmptyChildren(route, config))

export const processRoutes = (
  routes: RouteObject[],
  config: FrameworkConfig
): RouteObject[] =>
  buildRouteTree(routes, config).map(route => processRoute(route, config))

/**
 * 断言路由数组里没有重复的 path，重复即抛错
 * @description 判重与报错的唯一实现点（`formatRoutes` 与 `handleRootRoute` 共用）。
 *              报错必须带上冲突的 path 与来源组件，否则用户拿到的只是一句
 *              「不允许重复路径」——而 `pages/index.tsx` 与 `pages/home.tsx`
 *              都会被归一化成 `/`，光看目录根本猜不到是哪两个文件撞了。
 */
export const assertNoDuplicatePaths = (
  routes: RouteObject[],
  config: FrameworkConfig
): void => {
  const conflict = findDuplicateProperty(routes, 'path')
  if (!conflict) return

  const sources = conflict.items
    .map(route => {
      const component = route[config.componentKey]
      return typeof component === 'string' ? component : '<unknown>'
    })
    .join(', ')

  throw new Error(
    `There cannot be duplicate paths in a route: "${String(
      conflict.value
    )}" is used by ${conflict.items.length} routes (${sources})`
  )
}

export const handleRootRoute = (
  routes: (RouteObject & { isRoot?: boolean })[],
  config: FrameworkConfig
): RouteObject[] => {
  let rootRoute: RouteObject | undefined
  let homeRoute: RouteObject | undefined
  let notFoundRoute: RouteObject | undefined
  const filteredRoutes: RouteObject[] = []

  for (const route of routes) {
    if (route.isRoot) {
      if (rootRoute)
        throw new Error('There cannot be multiple root routes in a route')
      rootRoute = route
    } else if (route.path === '/') {
      homeRoute = route
    } else if (route.path === config.notFoundPath) {
      notFoundRoute = route
    } else {
      filteredRoutes.push(route)
    }
  }

  assertNoDuplicatePaths(filteredRoutes, config)

  const indexKey = config.indexKey as string
  const indexValue = config.indexValue
  const children = [
    homeRoute && { ...homeRoute, [indexKey]: indexValue },
    ...processRoutes(filteredRoutes, config),
    notFoundRoute && cleanIsRoot(notFoundRoute)
  ].filter((route): route is NonNullable<typeof route> => Boolean(route))

  // 唯一调用点是 `formatRoutes` 的 `routes.some(r => r.isRoot)` 分支，而任何 isRoot 路由都会
  // 在上面被赋给 rootRoute（多个则抛错），因此 rootRoute 必然存在。历史上并存的
  // `else if (notFoundRoute)`（把 404 单独顶成顶层路由）在该前置条件下**不可达** ——
  // 404 已作为 children 的最后一个成员返回，故删除，而不是留一条没人跑的路径。
  if (!rootRoute) return []

  return [cleanIsRoot({ ...rootRoute, children })]
}
