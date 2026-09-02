import type { RouteRecordRaw } from 'vue-router'
import { buildRouteTree } from './buildRouteTree'
import { cleanIsRoot } from './cleanIsRoot'
import { removeEmptyChildren } from './removeEmptyChildren'
import type { MyRouteObject, PageConfig, PagesComponentType } from './types'
import { hasDuplicateProperty, replaceBracketsWithColon } from './utils'

const pathCache = new Map<string, { compPath: string; basePath: string }>()
const basenameCache = new Map<string, string>()

const replacePaths = (routes: MyRouteObject[]): RouteRecordRaw[] => {
  return routes.map(route => {
    if (!('replacePath' in route) && !route.children?.length) {
      return route as RouteRecordRaw
    }

    const { replacePath, children, ...rest } = route
    const newRoute = { ...rest }

    if (replacePath) {
      if (replacePath.includes('[currentPath]')) {
        const currentPath = newRoute.path
        newRoute.path = replacePath.replace('[currentPath]', currentPath)
      } else {
        newRoute.path = replacePath
      }
    }

    if (children?.length) {
      ;(newRoute as MyRouteObject).children = replacePaths(children)
    }

    return newRoute as RouteRecordRaw
  })
}

const normalizePagePath = (key: string): string => {
  if (key.includes('index.vue')) return key.replace('index.vue', 'index.ts')
  if (key.includes('root.vue')) return key.replace('root.vue', 'root/index.ts')
  if (key.includes('404.vue')) return key.replace('404.vue', '404/index.ts')
  if (key.toLowerCase().includes('notfound.vue'))
    return key.toLowerCase().replace('notfound.vue', 'notfound/index.ts')
  return key
}

const getBasename = (filePath: string, ext?: string): string => {
  const cacheKey = ext ? filePath + ':' + ext : filePath
  if (basenameCache.has(cacheKey)) {
    return basenameCache.get(cacheKey)!
  }
  const parts = filePath.split('/')
  const lastPart = parts[parts.length - 1] || ''
  let result = lastPart
  if (ext && lastPart.endsWith(ext)) {
    result = lastPart.slice(0, -ext.length)
  }
  basenameCache.set(cacheKey, result)
  return result
}

const getDirname = (filePath: string): string => {
  const parts = filePath.split('/')
  parts.pop()
  return parts.join('/')
}

const getPathsFromConfig = (configPath: string) => {
  const cacheKey = configPath
  if (pathCache.has(cacheKey)) {
    return pathCache.get(cacheKey)!
  }

  let compPath: string
  let basePath: string

  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    const dirPath = getDirname(configPath).replace('/src/views', '')

    if (fileName === 'index') {
      compPath = configPath.replace('index.config.ts', 'index.ts')
      basePath = dirPath || '/'
    } else {
      compPath = configPath.slice(0, -10) + '.vue'
      basePath = dirPath ? dirPath + '/' + fileName : '/' + fileName
    }
  } else {
    compPath = configPath.replace('index.config.ts', 'index.ts')
    basePath =
      configPath.replace('/src/views', '').replace('/index.config.ts', '') ||
      '/'
  }

  const result = { compPath, basePath }
  pathCache.set(cacheKey, result)
  return result
}

const formatPath = (path: string): string => {
  const lowerPath = path.toLowerCase()
  if (lowerPath === '/home') return '/'
  if (lowerPath === '/notfound' || path === '/404') return '/:pathMatch(.*)*'
  return path.replace('/index.ts', '') || '/'
}

const getConfigFileName = (pagePath: string): string => {
  if (pagePath.endsWith('.vue')) {
    return pagePath.slice(0, -4) + '.config.ts'
  }
  return pagePath.replace('index.ts', 'index.config.ts')
}

const createBaseRoutes = (): MyRouteObject[] => {
  const pagesComponent = Object.fromEntries(
    Object.entries({
      ...import.meta.glob('/src/views/**/index.vue'),
      ...import.meta.glob('/src/views/*.vue')
    } as PagesComponentType).map(([key, value]) => [
      normalizePagePath(key),
      value
    ])
  )

  const pagesModule: Record<string, PageConfig> = import.meta.glob(
    '/src/views/**/*.config.ts',
    { eager: true, import: 'default' }
  )

  const result: (MyRouteObject & { isRoot?: boolean })[] = []

  for (const pagePath of Object.keys(pagesComponent)) {
    const configPath = getConfigFileName(pagePath)
    const content = pagesModule[configPath] || {}
    const { compPath, basePath } = getPathsFromConfig(configPath)
    const path = replaceBracketsWithColon(basePath || '/')

    const { path: replacePath, ...rest } = content
    const formattedPath = formatPath(path)

    result.push(
      Object.assign(
        {
          path: formattedPath,
          component: pagesComponent[compPath],
          isRoot: path === '/__root__',
          ...rest
        },
        replacePath ? { replacePath } : {}
      )
    )
  }

  return result
}

const processRoutes = (
  routes: MyRouteObject[],
  removeLeadingSlash = false
): MyRouteObject[] =>
  buildRouteTree(routes, removeLeadingSlash)
    .map(removeEmptyChildren)
    .map(cleanIsRoot)

const handleRootRoute = (
  routes: (MyRouteObject & { isRoot?: boolean })[]
): MyRouteObject[] => {
  let rootRoute: (MyRouteObject & { isRoot?: boolean }) | undefined
  let homeRoute: MyRouteObject | undefined
  let notFoundRoute: MyRouteObject | undefined
  const filteredRoutes: (MyRouteObject & { isRoot?: boolean })[] = []

  for (const route of routes) {
    if (route.isRoot) {
      if (rootRoute)
        throw new Error('There cannot be multiple root routes in a route')
      rootRoute = route
    } else if (route.path === '/') {
      homeRoute = route
    } else if (route.path === '/:pathMatch(.*)*') {
      notFoundRoute = route
    } else {
      filteredRoutes.push(route)
    }
  }

  if (hasDuplicateProperty(filteredRoutes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  const processedRoutes: (MyRouteObject & { isRoot?: boolean })[] = []

  if (rootRoute) {
    const children = [
      homeRoute && { ...homeRoute, path: '' },
      ...processRoutes(filteredRoutes, true),
      notFoundRoute && {
        ...notFoundRoute,
        path: notFoundRoute.path.slice(1)
      }
    ].filter(Boolean) as MyRouteObject[]
    processedRoutes.push({ ...rootRoute, path: '/', children })
  } else if (notFoundRoute) {
    processedRoutes.push(notFoundRoute)
  }

  return processedRoutes.map(cleanIsRoot)
}

export const createRoutes = (): RouteRecordRaw[] => {
  const routes = createBaseRoutes()

  if (routes.some((r: MyRouteObject & { isRoot?: boolean }) => r.isRoot))
    return replacePaths(handleRootRoute(routes))

  if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return replacePaths(processRoutes(routes))
}
