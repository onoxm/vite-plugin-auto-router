/**
 * 路由处理核心模块
 * @description 负责路由创建、格式化、树结构构建等
 */

import {
  extractIdentifier,
  hasDuplicateProperty,
  replaceBracketsWithColon
} from '../utils'
import type { PageConfigBase } from './types'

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
}

export const REACT_CONFIG: FrameworkConfig = {
  componentKey: 'element',
  componentExts: ['.tsx', '.jsx'],
  notFoundPath: '/*',
  indexKey: 'index',
  indexValue: true
}

export const VUE_CONFIG: FrameworkConfig = {
  componentKey: 'component',
  componentExts: ['.vue'],
  notFoundPath: '/:pathMatch(.*)*',
  indexKey: 'path',
  indexValue: ''
}

const PATH_REPLACEMENTS: Record<string, string> = {
  '/home': '/',
  '/__root__': '/'
}

const getBasename = (filePath: string, ext?: string): string => {
  const parts = filePath.split('/')
  const lastPart = parts[parts.length - 1]
  if (ext && lastPart.endsWith(ext)) {
    return lastPart.slice(0, -ext.length)
  }
  return lastPart
}

const getDirname = (filePath: string): string => {
  const parts = filePath.split('/')
  parts.pop()
  return parts.join('/')
}

const getConfigFileName = (
  pagePath: string,
  useTs: boolean,
  framework: 'react' | 'vue',
  identifier: string
): string => {
  const configExt = `${useTs ? 'ts' : 'js'}`
  if (framework === 'react') {
    const componentExt = useTs ? '.tsx' : '.jsx'
    if (pagePath.endsWith(componentExt)) {
      return pagePath.slice(0, -4) + `${identifier}${configExt}`
    }
  }
  const indexExt = `index.${useTs ? 'ts' : 'js'}`
  return pagePath.replace(indexExt, `index${identifier}${configExt}`)
}

const formatPageModule = (
  pagesString: Record<string, string>,
  pagesModule: Record<string, PageConfigBase>,
  useTs: boolean,
  framework: 'react' | 'vue',
  identifier: string
): [string, PageConfigBase][] => {
  return Object.keys(pagesString).map(page => {
    const configKey = getConfigFileName(page, useTs, framework, identifier)
    return [configKey, pagesModule[configKey] || {}]
  })
}

const checkKeepSpecialPath = (
  pathStr: string,
  keepHome: boolean,
  keepRoot: boolean
) => {
  if (keepHome && pathStr === '/home') return '/home'
  if (keepRoot && pathStr === '/__root__') return '/__root__'
  return PATH_REPLACEMENTS[pathStr]
}

const normalizePath = (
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

const getCompPathFromConfig = (
  configPath: string,
  useTs: boolean,
  framework: 'react' | 'vue',
  identifier: string
): string => {
  const configExt = `${identifier}${useTs ? 'ts' : 'js'}`
  if (configPath.endsWith(configExt)) {
    const fileName = getBasename(configPath, configExt)
    const indexExt = `index.${useTs ? 'ts' : 'js'}`
    if (fileName === 'index') {
      return configPath.replace(`index${configExt}`, indexExt)
    }
    const componentExt =
      framework === 'react' ? (useTs ? '.tsx' : '.jsx') : '.vue'
    return configPath.slice(0, -configExt.length) + componentExt
  }
  const indexExt = `index.${useTs ? 'ts' : 'js'}`
  return configPath.replace(`index${configExt}`, indexExt)
}

const getRawPathFromConfig = (
  configPath: string,
  pagesDir: string,
  useTs: boolean,
  identifier: string
): string => {
  const configExt = `${identifier}${useTs ? 'ts' : 'js'}`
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
 * 创建基础路由数组
 * @description 从扫描的组件和配置文件中生成初始路由
 */
export const createBaseRoutes = async (
  pagesComponent: Record<string, string>,
  pagesConfig: Record<string, PageConfigBase>,
  pagesDir: string,
  useTs: boolean,
  keepHome: boolean,
  keepRoot: boolean,
  framework: 'react' | 'vue',
  config: FrameworkConfig,
  configPattern: string
) => {
  const identifier = extractIdentifier(configPattern)
  const result: (RouteObject & { isRoot?: boolean })[] = []

  for (const [pagePath, page] of formatPageModule(
    pagesComponent,
    pagesConfig,
    useTs,
    framework,
    identifier
  )) {
    const compPath = getCompPathFromConfig(
      pagePath,
      useTs,
      framework,
      identifier
    )

    if (framework === 'react' && !pagesComponent[compPath]) continue

    const rawPath =
      getRawPathFromConfig(pagePath, `/${pagesDir}`, useTs, identifier) || '/'
    const processedPath = replaceBracketsWithColon(rawPath, useTs, framework)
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

export const removeEmptyChildren = (
  route: RouteObject,
  framework: 'react' | 'vue'
): RouteObject => {
  const { children } = route

  if (!children?.length) {
    const { children: _, ...rest } = route
    return rest
  }

  const processedChildren = children.map((child: RouteObject) =>
    removeEmptyChildren(child, framework)
  )

  if (route.type === 'wrap') {
    return { ...route, children: processedChildren }
  }

  const componentKey = framework === 'react' ? 'element' : 'component'
  const component = route[componentKey]

  if (!component) {
    const { [componentKey]: _, ...rest } = route
    return { ...rest, children: processedChildren }
  }

  const { path, [componentKey]: comp, type, children: _, ...rest } = route
  const indexKey = framework === 'react' ? 'index' : 'path'
  const indexValue = framework === 'react' ? true : ''

  return {
    path,
    children: [
      { [indexKey]: indexValue, [componentKey]: comp, ...rest } as RouteObject,
      ...processedChildren
    ]
  }
}

const processSingleRoute = (
  route: RouteObject,
  framework: 'react' | 'vue'
): RouteObject => {
  if (framework === 'react' && route.index) {
    return route
  }
  if (framework === 'vue' && !route.path) {
    return route
  }

  if (route.type !== 'wrap') {
    const { path: routePath, children, ...extraProps } = route
    const hasExtraProps = Object.keys(extraProps).length > 0

    if (hasExtraProps) {
      const indexKey = framework === 'react' ? 'index' : 'path'
      const indexValue = framework === 'react' ? true : ''
      const indexRoute: RouteObject = {
        path: '',
        [indexKey]: indexValue,
        ...extraProps
      }

      return {
        path: routePath,
        children: [
          indexRoute,
          ...(children || []).map((child: RouteObject) =>
            processSingleRoute(child, framework)
          )
        ]
      }
    }
  }

  if (route.children) {
    return {
      ...route,
      children: route.children.map((child: RouteObject) =>
        processSingleRoute(child, framework)
      )
    }
  }

  return route
}

const formatRouteTree = (
  routes: RouteObject[],
  framework: 'react' | 'vue'
): RouteObject[] => {
  return routes.map(route => processSingleRoute(route, framework))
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
  framework: 'react' | 'vue'
): RouteObject[] => {
  const treeStructure = buildTreeStructure(routes)
  return formatRouteTree(treeStructure, framework)
}

const processRoute = (route: RouteObject): RouteObject =>
  cleanIsRoot(removeEmptyChildren(route, 'react'))

const processRoutes = (
  routes: RouteObject[],
  framework: 'react' | 'vue'
): RouteObject[] => buildRouteTree(routes, framework).map(processRoute)

const handleRootRoute = (
  routes: (RouteObject & { isRoot?: boolean })[],
  framework: 'react' | 'vue',
  config: FrameworkConfig
) => {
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

  let children
  if (framework === 'react') {
    const indexKey = config.indexKey as string
    const indexValue = config.indexValue as boolean
    children = [
      homeRoute && { ...homeRoute, [indexKey]: indexValue },
      ...processRoutes(filteredRoutes, framework)
    ].filter((route): route is NonNullable<typeof route> => Boolean(route))
  } else {
    children = [homeRoute, ...processRoutes(filteredRoutes, framework)].filter(
      (route): route is NonNullable<typeof route> => Boolean(route)
    )
  }

  const result: RouteObject[] = []

  if (rootRoute) {
    result.push(cleanIsRoot({ ...rootRoute, children }))
  }

  if (notFoundRoute) {
    result.push(cleanIsRoot(notFoundRoute))
  }

  return result
}

export const formatRoutes = (
  routes: (RouteObject & { isRoot?: boolean })[],
  framework: 'react' | 'vue',
  config: FrameworkConfig
) => {
  if (routes.some(r => r.isRoot))
    return handleRootRoute(routes, framework, config)

  if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return processRoutes(routes, framework)
}
