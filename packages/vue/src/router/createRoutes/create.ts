import type { RouteRecordRaw } from 'vue-router'
import { buildRouteTree } from './buildRouteTree'
import { cleanIsRoot } from './cleanIsRoot'
import { removeEmptyChildren } from './removeEmptyChildren'
import type { MyRouteObject, PageConfig, PageStringType } from './types'
import { hasDuplicateProperty, replaceBracketsWithColon } from './utils'

const normalizePagePath = (key: string): string => {
  if (key.includes('index.vue')) return key.replace('index.vue', 'index.ts')
  if (key.includes('root.vue')) return key.replace('root.vue', 'root/index.ts')
  if (key.includes('404.vue')) return key.replace('404.vue', '404/index.ts')
  if (key.toLowerCase().includes('notfound.vue'))
    return key.toLowerCase().replace('notfound.vue', 'notfound/index.ts')
  return key
}

const createPageString = (pagesString: PageStringType): PageStringType =>
  Object.fromEntries(
    Object.entries(pagesString).map(([key, value]) => [
      normalizePagePath(key),
      value
    ])
  )

const getBasename = (filePath: string, ext?: string): string => {
  const parts = filePath.split('/')
  const lastPart = parts[parts.length - 1] || ''
  if (ext && lastPart.endsWith(ext)) {
    return lastPart.slice(0, -ext.length)
  }
  return lastPart
}

const getConfigFileName = (pagePath: string): string => {
  if (pagePath.endsWith('.vue')) {
    return pagePath.slice(0, -4) + '.config.ts'
  }
  return pagePath.replace('index.ts', 'index.config.ts')
}

const formatPageModule = (
  pagesString: PageStringType,
  pagesModule: Record<string, PageConfig>
): [string, PageConfig][] =>
  Object.keys(pagesString).map(page => {
    const newPage = getConfigFileName(page)
    return [newPage, pagesModule[newPage] || {}]
  })

const formatPath = (path: string): string => {
  const lowerPath = path.toLowerCase()
  if (lowerPath === '/home') return '/'
  if (lowerPath === '/notfound' || path === '/404') return '/:pathMatch(.*)*'
  return path.replace('/index.ts', '') || '/'
}

const getDirname = (filePath: string): string => {
  const parts = filePath.split('/')
  parts.pop()
  return parts.join('/')
}

const getCompPathFromConfig = (configPath: string): string => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    if (fileName === 'index') {
      return configPath.replace('index.config.ts', 'index.ts')
    }
    return configPath.slice(0, -10) + '.vue'
  }
  return configPath.replace('index.config.ts', 'index.ts')
}

const getBasePathFromConfig = (configPath: string): string => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    const dirPath = getDirname(configPath).replace('/src/views', '')
    if (fileName === 'index') {
      return dirPath || '/'
    }
    return dirPath ? `${dirPath}/${fileName}` : `/${fileName}`
  }
  return (
    configPath.replace('/src/views', '').replace('/index.config.ts', '') || '/'
  )
}

const createBaseRoutes = (): MyRouteObject[] => {
  const pagesString = createPageString({
    ...import.meta.glob('/src/views/**/index.ts'),
    ...import.meta.glob('/src/views/**/index.vue'),
    ...import.meta.glob('/src/views/*.vue')
  } as PageStringType)

  const pagesModule: Record<string, PageConfig> = import.meta.glob(
    '/src/views/**/*.config.ts',
    { eager: true, import: 'default' }
  )

  return formatPageModule(pagesString, pagesModule).map(
    ([pagePath, content]) => {
      const basePath = getBasePathFromConfig(pagePath)
      const path = replaceBracketsWithColon(content?.path || basePath || '/')
      const compPath = getCompPathFromConfig(pagePath)
      const name = path.split('/').filter(Boolean).join('-') || 'index'

      return {
        path: formatPath(path),
        name,
        component: pagesString[compPath],
        isRoot: path === '/root',
        ...content!
      }
    }
  )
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
      ...processRoutes(filteredRoutes, true)
    ].filter(Boolean) as MyRouteObject[]
    processedRoutes.push({ ...rootRoute, path: '/', children })
  }

  if (notFoundRoute) processedRoutes.push(notFoundRoute)

  return processedRoutes.map(cleanIsRoot)
}

export const createRoutes = (): RouteRecordRaw[] => {
  const routes = createBaseRoutes()

  if (routes.some((r: MyRouteObject & { isRoot?: boolean }) => r.isRoot))
    return handleRootRoute(routes) as RouteRecordRaw[]

  if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return processRoutes(routes) as RouteRecordRaw[]
}
