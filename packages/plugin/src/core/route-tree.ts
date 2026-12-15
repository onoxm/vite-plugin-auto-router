/**
 * 路由树构建与格式化
 * @description 将扁平路由数组构建为嵌套树结构，并处理 root/home/404 特殊路由。
 *              类型（RouteObject/FrameworkConfig）通过 type-only import 引自 ./routes-builder，
 *              运行时不产生反向依赖，依赖图保持单向：routes-builder → route-tree。
 */

import { findDuplicateProperty } from './helpers'
import { getRouteConfigSpread } from '../utils/code-fragment'
import { cleanIsRoot, removeEmptyChildren } from './route-transforms'
import type { FrameworkConfig } from './contracts'
import type { RouteObject } from './routes-builder'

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

  // isLayout 容器与 wrap 一样豁免：容器自身的 element/component 是**布局组件**，
  // 必须留在节点自身当外壳，不能像普通页面那样下推到 index 子路由
  if (route.type !== 'wrap' && !route.isLayout) {
    // groupChain / layoutChain 都是**路由身份**元数据（这个节点来自哪个分组目录、
    // 被哪些布局覆盖），不是页面配置：它们必须留在容器节点自身，不能跟着 other
    // extraProps 下推到 index 子路由 —— 否则预览标注会挂在 `(index)` 行上，分组目录
    // 布局的归拢阶段（wrapGroupLayouts）也读不到布局链。
    const {
      path: routePath,
      children,
      replacePath,
      groupChain,
      layoutChain,
      layoutFiles,
      // asIndex 是**配置指令**（要不要拆），不是路由字段：必须在此剔除，否则它会
      // 跟着其余配置一起下推到 index 子路由、漏进生成产物
      asIndex: asIndexFlag,
      ...extraProps
    } = route
    // 独立配置模块的运行时字段挂在 Symbol 上，不会出现在 Object.keys 里；
    // 只带运行时字段的页面也要能被 `asIndex` 下推成 index 子路由
    const hasIndexContent =
      Object.keys(extraProps).length > 0 ||
      getRouteConfigSpread(extraProps) !== undefined
    // 只有显式 `asIndex: true` 才生效；`false` / 未设置等同「不作要求」
    const asIndex = asIndexFlag === true

    // 两种情形才把节点自身的页面配置下推成 index 子路由：
    // 1) 节点**确有子路由**：叶子页面（`children` 为空）直接把配置留在节点自身，
    //    产物是 `{ path, element }`，不再多套一层 index 外壳 —— 那层外壳一旦生成
    //    就**折不掉**（外壳节点已不持有组件，`removeEmptyChildren` 的保留条件恰是它）；
    // 2) 页面配置显式写了 `asIndex: true`：即便没有子路由，也按用户意图下推成
    //    `{ path, children: [{ index: true, element }] }`（Vue 为 `path: ''`）。
    // 改为按需拆分不牵动其它阶段：`applyLayouts` 跑在拆分**之前**的扁平阶段并从节点
    // 直接读组件占位符、`buildTreeStructure` 只按 path 前缀挂载、`wrapGroupLayouts`
    // 只搬位置，三者都不依赖这层外壳。
    if (hasIndexContent && (children?.length || asIndex)) {
      // index 子路由的形状交给 adapter：React 是 `{ index: true }`（**没有 path 字段**），
      // Vue 是 `{ path: '' }`。此前这里硬编码 `path: ''`，让 React 也背上一个并非原生的
      // path 字段 —— `applyLayouts` 与 `removeEmptyChildren` 两处早就是原生形状。
      const indexRoute: RouteObject = {
        [indexKey]: indexValue,
        ...extraProps
      }

      return {
        path: routePath,
        ...(replacePath ? { replacePath } : {}),
        ...(groupChain ? { groupChain } : {}),
        ...(layoutChain ? { layoutChain } : {}),
        ...(layoutFiles ? { layoutFiles } : {}),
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
    // 保留预置的 children：布局容器会先把同目录 index 页面挂进来（见 applyLayouts），
    // 若在此重置为 []，该子路由会被悄无声息地丢掉
    const currentRoute = { ...route, children: route.children ?? [] }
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
 * 取路由节点上用于报错的组件来源
 * @description 两个断言函数都要在报错里点名「是哪个文件」，取来源的写法一致；收敛在此，
 *              避免一处改了形态（如占位 key 的拼装方式）另一处还是旧写法。
 */
const getRouteSource = (
  route: RouteObject,
  config: FrameworkConfig
): string => {
  const component = route[config.componentKey]
  return typeof component === 'string' ? component : '<unknown>'
}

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
    .map(route => getRouteSource(route, config))
    .join(', ')

  throw new Error(
    `There cannot be duplicate paths in a route: "${String(
      conflict.value
    )}" is used by ${conflict.items.length} routes (${sources})`
  )
}

/**
 * 断言没有「分组目录里的 404 / notfound 页面」，有则抛错
 * @description 分组段不占 URL 段（见 `stripGroupSegments`），`(marketing)/404.tsx`
 *              的最终 path 与顶层的 `404.tsx` 一样会被 `normalizePath` 判成
 *              `notFoundPath`。但它物理上位于分组目录内，属于误写：静默当成全局 404
 *              会让人完全看不出问题，若同时还有顶层 404 还会撞成一条难懂的重复 path 报错。
 *              这里在进入建树前直接抛错，把问题定位到具体文件。
 *              只约束分组内；`pages` 下普通子目录的 404（如 `user/404.tsx`）行为不变。
 */
export const assertNoGroupedNotFound = (
  routes: RouteObject[],
  config: FrameworkConfig
): void => {
  const offender = routes.find(
    route => route.groupChain?.length && route.path === config.notFoundPath
  )
  if (!offender) return

  const source = getRouteSource(offender, config)
  const group = offender.groupChain!.map(name => `(${name})`).join('/')

  throw new Error(
    `404/notfound cannot live inside a route group: "${source}" is in group "${group}" and would resolve to "${config.notFoundPath}". Move it to the pages root.`
  )
}

export const handleRootRoute = (
  routes: RouteObject[],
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
