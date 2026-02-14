import type { RouteRecordRaw } from 'vue-router'
import { buildRouteTree } from './buildRouteTree'
import { cleanIsRoot } from './cleanIsRoot'
import { removeEmptyChildren } from './removeEmptyChildren'
import type { MyRouteObject, PageConfig, PageStringType } from './types'
import { hasDuplicateProperty, replaceBracketsWithColon } from './utils'

const normalizePagePath = (key: string): string => {
  if (key.includes('index.vue')) {
    return key.replace('index.vue', 'index.ts')
  }
  if (key.includes('root.vue')) {
    return key.replace('root.vue', 'root/index.ts')
  }
  if (key.includes('404.vue')) {
    return key.replace('404.vue', '404/index.ts')
  }
  if (key.toLocaleLowerCase().includes('notfound.vue')) {
    return key.toLocaleLowerCase().replace('notfound.vue', 'notfound/index.ts')
  }
  return key
}

const createPageString = (pagesString: PageStringType) => {
  const result: PageStringType = {}

  for (const [key, value] of Object.entries(pagesString)) {
    const newKey = normalizePagePath(key)
    result[newKey] = value
  }

  return result
}

const formatPageModule = (
  pagesString: PageStringType,
  pagesModule: Record<string, PageConfig>
): [string, PageConfig][] => {
  return Object.keys(pagesString).map(page => {
    const newPage = page.replace('index.ts', 'page.ts')
    return pagesModule[newPage]
      ? [newPage, pagesModule[newPage]]
      : [newPage, {}]
  })
}

const formatPath = (path: string) => {
  return path.toLocaleLowerCase() === '/home'
    ? '/'
    : path.toLocaleLowerCase() === '/notfound' || path === '/404'
      ? '/*'
      : path.replace('/index.ts', '') || '/'
}

const createBaseRoutes = () => {
  const pagesString = createPageString({
    ...import.meta.glob('/src/views/**/index.ts'),
    ...import.meta.glob('/src/views/**/index.vue'),
    ...import.meta.glob('/src/views/*.vue')
  } as PageStringType)

  const pagesModule: Record<string, PageConfig> = import.meta.glob(
    '/src/views/**/page.ts',
    {
      eager: true,
      import: 'default'
    }
  )

  return formatPageModule(pagesString, pagesModule).map(
    ([pagePath, content]) => {
      const path: string = replaceBracketsWithColon(
        content?.path ||
          pagePath.replace('/src/views', '').replace('/page.ts', '') ||
          '/'
      )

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
  removeLeadingSlash: boolean = false
) => {
  return buildRouteTree(routes, removeLeadingSlash)
    .map(removeEmptyChildren)
    .map(cleanIsRoot)
}

const handleRootRoute = (routes: (MyRouteObject & { isRoot?: boolean })[]) => {
  const rootRoutes = routes.filter(r => r.isRoot)
  if (rootRoutes.length > 1)
    throw new Error('There cannot be multiple root routes in a route')

  const [rootRoute] = rootRoutes
  const homeRoute = routes.find(r => r.path === '/')
  const notFoundRoute = routes.find(r => r.path === '/*')

  const filteredRoutes = routes.filter(
    r => r !== rootRoute && r !== homeRoute && r !== notFoundRoute
  )

  if (hasDuplicateProperty(filteredRoutes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  const processedRoutes = [
    rootRoute && {
      ...rootRoute,
      path: '/',
      children: [
        homeRoute && { ...homeRoute, path: '' },
        ...processRoutes(filteredRoutes, true)
      ].filter((route): route is NonNullable<typeof route> => Boolean(route))
    },
    notFoundRoute
  ].filter((route): route is NonNullable<typeof route> => Boolean(route))

  return processedRoutes.map(cleanIsRoot)
}

export const createRoutes = () => {
  const routes = createBaseRoutes()

  if (routes.some(r => r.isRoot))
    return handleRootRoute(routes) as RouteRecordRaw[]

  if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return processRoutes(routes) as RouteRecordRaw[]
}
