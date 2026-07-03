/**
 * 路由树构建模块（纯函数层）
 * @description 负责将扫描到的 {组件路径, 组件占位符} 和 {配置路径, PageConfig} 映射
 *              转换为最终的 RouteObject[] 数组。
 *              处理流程：createBaseRoutes → formatRoutes → replacePaths
 *              所有函数都是纯函数：输入 → 输出，无副作用，无文件 I/O。
 *              框架差异（React/Vue）通过 FrameworkConfig 配置对象统一驱动。
 */

import {
  extractIdentifier,
  hasDuplicateProperty,
  replaceBracketsWithColon
} from '../utils'
import {
  formatPageModule,
  getCompPathFromConfig,
  getRawPathFromConfig,
  normalizePath
} from './route-paths'
import { cleanIsRoot, removeEmptyChildren } from './route-transforms'
import type { PageConfigBase } from './scanner'

// ============================================================
// re-export：路径工具与转换函数已拆分到独立文件
// ============================================================

export {
  getBasename,
  getComponentExt,
  getCompPathFromConfig,
  getConfigFileName,
  getDirname,
  getRawPathFromConfig,
  normalizePath
} from './route-paths'
export {
  cleanIsRoot,
  removeEmptyChildren,
  replacePaths
} from './route-transforms'

// ============================================================================
// 类型定义
// ============================================================================

export interface RouteObject {
  path: string
  index?: boolean
  element?: unknown
  component?: unknown
  children?: RouteObject[]
  type?: 'single' | 'wrap'
  replacePath?: string
  isRoot?: boolean
  [key: string]: unknown
}

export interface FrameworkConfig {
  componentKey: string
  componentExts: string[]
  notFoundPath: string
  indexKey?: string
  indexValue?: string | boolean
  normalizedIndexExts: string[]
  autoRouterExts: { ts: string; js: string }
  checkComponentExists?: boolean
}

// ============================================================================
// 创建基础路由（从组件和配置映射生成）
// ============================================================================

export interface CreateBaseRoutesInput {
  pagesComponent: Record<string, string>
  pagesConfig: Record<string, PageConfigBase>
  pagesDir: string
  isTs: boolean
  keepHome: boolean
  keepRoot: boolean
  config: FrameworkConfig
  configPattern: string
  /** 预计算的 identifier，避免重复调用 extractIdentifier */
  identifier?: string
}

/**
 * 根据扫描到的组件和配置文件映射，生成基础路由数组
 * @description 纯函数：仅依赖输入参数，无副作用
 */
export const createBaseRoutes = (
  input: CreateBaseRoutesInput
): (RouteObject & { isRoot?: boolean })[] => {
  const {
    pagesComponent,
    pagesConfig,
    pagesDir,
    isTs,
    keepHome,
    keepRoot,
    config,
    configPattern,
    identifier: precomputedIdentifier
  } = input

  const identifier = precomputedIdentifier ?? extractIdentifier(configPattern)
  const result: (RouteObject & { isRoot?: boolean })[] = []

  for (const [pagePath, page] of formatPageModule(
    pagesComponent,
    pagesConfig,
    isTs,
    config,
    identifier
  )) {
    const compPath = getCompPathFromConfig(pagePath, isTs, config, identifier)

    if (config.checkComponentExists && !pagesComponent[compPath]) continue

    const rawPath =
      getRawPathFromConfig(pagePath, `/${pagesDir}`, isTs, identifier) || '/'
    const processedPath = replaceBracketsWithColon(rawPath)
    const routePath = normalizePath(
      processedPath,
      keepHome,
      keepRoot,
      config.notFoundPath
    )

    const { path: replacePath, ...rest } = page

    result.push(
      Object.assign(
        {
          path: routePath,
          isRoot: keepRoot ? false : processedPath === '/__root__',
          [config.componentKey]: pagesComponent[compPath],
          ...rest
        },
        replacePath ? { replacePath } : {}
      )
    )
  }

  return result
}

// ============================================================================
// 构建路由树（扁平路由 → 嵌套路由）
// ============================================================================

const processSingleRoute = (
  route: RouteObject,
  config: FrameworkConfig
): RouteObject => {
  const indexKey = config.indexKey as string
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
    .sort((a, b) => a.path.length - b.path.length)

  for (const route of sortedRoutes) {
    const routePath = route.path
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

const processRoutes = (
  routes: RouteObject[],
  config: FrameworkConfig
): RouteObject[] =>
  buildRouteTree(routes, config).map(route => processRoute(route, config))

const handleRootRoute = (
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

  if (hasDuplicateProperty(filteredRoutes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  const indexKey = config.indexKey as string
  const indexValue = config.indexValue
  const children = [
    homeRoute && { ...homeRoute, [indexKey]: indexValue },
    ...processRoutes(filteredRoutes, config)
  ].filter((route): route is NonNullable<typeof route> => Boolean(route))

  const result: RouteObject[] = []

  if (rootRoute) {
    result.push(cleanIsRoot({ ...rootRoute, children }))
  }

  if (notFoundRoute) {
    result.push(cleanIsRoot(notFoundRoute))
  }

  return result
}

/**
 * 路由格式化总入口：root 路由检测 → 树结构构建 → children 清理
 */
export const formatRoutes = (
  routes: (RouteObject & { isRoot?: boolean })[],
  config: FrameworkConfig
): RouteObject[] => {
  if (routes.some(r => r.isRoot)) return handleRootRoute(routes, config)

  if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return processRoutes(routes, config)
}
