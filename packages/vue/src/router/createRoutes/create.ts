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

const formatPageModule = (
  pagesString: PageStringType,
  pagesModule: Record<string, PageConfig>
): [string, PageConfig][] =>
  Object.keys(pagesString).map(page => {
    const newPage = page.replace('index.ts', 'page.ts')
    return [newPage, pagesModule[newPage] || {}]
  })

const formatPath = (path: string): string => {
  const lowerPath = path.toLowerCase()
  if (lowerPath === '/home') return '/'
  if (lowerPath === '/notfound' || path === '/404') return '/:pathMatch(.*)*'
  return path.replace('/index.ts', '') || '/'
}

const createBaseRoutes = (): MyRouteObject[] => {
  const pagesString = createPageString({
    ...import.meta.glob('/src/views/**/index.ts'),
    ...import.meta.glob('/src/views/**/index.vue'),
    ...import.meta.glob('/src/views/*.vue')
  } as PageStringType)

  const pagesModule: Record<string, PageConfig> = import.meta.glob(
    '/src/views/**/page.ts',
    { eager: true, import: 'default' }
  )

  return formatPageModule(pagesString, pagesModule).map(
    ([pagePath, content]) => {
      const basePath = pagePath
        .replace('/src/views', '')
        .replace('/page.ts', '')
      const path = replaceBracketsWithColon(content?.path || basePath || '/')
      const compPath = pagePath.replace('page.ts', 'index.ts')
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
