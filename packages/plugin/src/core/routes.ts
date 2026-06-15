/**
 * 路由处理核心模块（纯函数层）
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
import type { PageConfigBase } from './scanner'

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
  /**
   * Vue 专用：在 buildRouteTree 中是否移除路径前导斜杠
   * React: false | undefined
   * Vue: true（在根路由嵌套时需要去掉子路由的前导斜杠）
   */
  removeLeadingSlash?: boolean
}

// ============================================================================
// 常量 & 基础工具
// ============================================================================

const PATH_REPLACEMENTS: Record<string, string> = {
  '/home': '/',
  '/__root__': '/'
}

// ============================================================================
// 路径工具
// ============================================================================

export const getBasename = (filePath: string, ext?: string): string => {
  const parts = filePath.split('/')
  const lastPart = parts[parts.length - 1]
  if (ext && lastPart.endsWith(ext)) {
    return lastPart.slice(0, -ext.length)
  }
  return lastPart
}

export const getDirname = (filePath: string): string => {
  const parts = filePath.split('/')
  parts.pop()
  return parts.join('/')
}

export const getComponentExt = (
  componentExts: string[],
  isTs: boolean
): string => {
  return isTs ? componentExts[0] : (componentExts[1] ?? componentExts[0])
}

export const getConfigFileName = (
  pagePath: string,
  isTs: boolean,
  config: FrameworkConfig,
  identifier: string
): string => {
  const configExt = `${isTs ? 'ts' : 'js'}`
  const componentExt = getComponentExt(config.componentExts, isTs)
  if (pagePath.endsWith(componentExt)) {
    return pagePath.slice(0, -componentExt.length) + `${identifier}${configExt}`
  }
  const indexExt = config.normalizedIndexExts[isTs ? 0 : 1]
  return pagePath.replace(indexExt, `index${identifier}${configExt}`)
}

export const getCompPathFromConfig = (
  configPath: string,
  isTs: boolean,
  config: FrameworkConfig,
  identifier: string
): string => {
  const configExt = `${identifier}${isTs ? 'ts' : 'js'}`
  if (configPath.endsWith(configExt)) {
    const fileName = getBasename(configPath, configExt)
    const indexExt = config.normalizedIndexExts[isTs ? 0 : 1]
    if (fileName === 'index') {
      return configPath.replace(`index${configExt}`, indexExt)
    }
    const componentExt = getComponentExt(config.componentExts, isTs)
    return configPath.slice(0, -configExt.length) + componentExt
  }
  const indexExt = config.normalizedIndexExts[isTs ? 0 : 1]
  return configPath.replace(`index${configExt}`, indexExt)
}

/**
 * 从配置文件路径中提取原始路由路径
 * @param pagesDir pages 目录的相对路径，**必须带前导斜杠**（如 '/src/pages'），
 *                 用于从 configPath 中截取去掉前缀后的部分
 */
export const getRawPathFromConfig = (
  configPath: string,
  pagesDir: string,
  isTs: boolean,
  identifier: string
): string => {
  const configExt = `${identifier}${isTs ? 'ts' : 'js'}`
  if (configPath.endsWith(configExt)) {
    const fileName = getBasename(configPath, configExt)
    const dirPath = getDirname(configPath).replace(pagesDir, '')
    if (fileName === 'index') {
      return dirPath || '/'
    }
    return dirPath ? `${dirPath}/${fileName}` : `/${fileName}`
  }
  return (
    configPath.replace(pagesDir, '').replace(`/index${configExt}`, '') || '/'
  )
}

/**
 * 将 { pagesComponent, pagesConfig } 格式化为 [configPath, pageConfig][] 数组
 */
export const formatPageModule = (
  pagesString: Record<string, string>,
  pagesModule: Record<string, PageConfigBase>,
  isTs: boolean,
  config: FrameworkConfig,
  identifier: string
): [string, PageConfigBase][] => {
  return Object.keys(pagesString).map(page => {
    const configKey = getConfigFileName(page, isTs, config, identifier)
    return [configKey, pagesModule[configKey] || {}]
  })
}

// ============================================================================
// 路径标准化
// ============================================================================

const checkKeepSpecialPath = (
  pathStr: string,
  keepHome: boolean,
  keepRoot: boolean
): string | undefined => {
  if (keepHome && pathStr === '/home') return '/home'
  if (keepRoot && pathStr === '/__root__') return '/__root__'
  return PATH_REPLACEMENTS[pathStr]
}

export const normalizePath = (
  pathStr: string,
  keepHome: boolean,
  keepRoot: boolean,
  notFoundPath: string
): string => {
  const normalized = checkKeepSpecialPath(pathStr, keepHome, keepRoot)
  if (normalized) return normalized

  const lowerPath = pathStr.toLowerCase()
  if (lowerPath === '/notfound' || pathStr === '/404') return notFoundPath

  return pathStr
}

// ============================================================================
// 创建基础路由（从组件和配置映射生成）
// ============================================================================

export interface CreateBaseRoutesInput {
  pagesComponent: Record<string, string>
  pagesConfig: Record<string, PageConfigBase>
  // 相对 projectRoot 的 pages 目录路径，**不带前后斜杠**（如 'src/pages'）
  // 传入后在 createBaseRoutes 内部会拼接 '/' 前缀，用于匹配 pagesComponent 的 key
  pagesDir: string
  isTs: boolean
  keepHome: boolean
  keepRoot: boolean
  config: FrameworkConfig
  configPattern: string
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
    configPattern
  } = input

  const identifier = extractIdentifier(configPattern)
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
// 路径替换（支持 [currentPath] 占位符）
// ============================================================================

export const replacePaths = (routes: RouteObject[]): RouteObject[] => {
  return routes.map(route => {
    if (!('replacePath' in route) && !route.children?.length) {
      return route
    }

    const { replacePath, children, ...rest } = route
    const newRoute = { ...rest }

    if (replacePath) {
      if (replacePath.includes('[currentPath]')) {
        const currentPath = newRoute.path
        let newPath = replacePath.replace('[currentPath]', currentPath)
        newPath = newPath.replace(/\/+/g, '/')
        newRoute.path = newPath
      } else {
        newRoute.path = replacePath
      }
    }

    if (children?.length) {
      newRoute.children = replacePaths(children)
    }

    return newRoute
  })
}

// ============================================================================
// 清除 isRoot 属性
// ============================================================================

export const cleanIsRoot = (route: RouteObject): RouteObject => {
  const { isRoot, type, children, ...rest } = route as RouteObject & {
    isRoot?: boolean
    type?: unknown
  }

  if (!children?.length) {
    return rest
  }

  return {
    ...rest,
    children: children.map(cleanIsRoot)
  }
}

// ============================================================================
// 移除空 children 并处理 index 路由
// ============================================================================

export const removeEmptyChildren = (
  route: RouteObject,
  config: FrameworkConfig
): RouteObject => {
  const { children } = route

  if (!children?.length) {
    const { children: _, ...rest } = route
    return rest as RouteObject
  }

  const processedChildren = children.map((child: RouteObject) =>
    removeEmptyChildren(child, config)
  )

  if (route.type === 'wrap') {
    return { ...route, children: processedChildren }
  }

  const componentKey = config.componentKey
  const component = route[componentKey]

  if (!component) {
    const { [componentKey]: _, ...rest } = route
    return { ...rest, children: processedChildren } as RouteObject
  }

  const { path, [componentKey]: comp, type, children: _, ...rest } = route
  const indexKey = config.indexKey as string
  const indexValue = config.indexValue as string | boolean

  return {
    path,
    children: [
      { [indexKey]: indexValue, [componentKey]: comp, ...rest } as RouteObject,
      ...processedChildren
    ]
  }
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

const formatRouteTree = (
  routes: RouteObject[],
  config: FrameworkConfig
): RouteObject[] => {
  return routes.map(route => processSingleRoute(route, config))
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
  return formatRouteTree(treeStructure, config)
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
