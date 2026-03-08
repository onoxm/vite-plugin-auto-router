import {
  type ComponentType,
  type JSX,
  lazy,
  type LazyExoticComponent,
  Suspense
} from 'react'
import { type RouteObject } from 'react-router'
import { buildRouteTree } from './buildRouteTree'
import { cleanIsRoute } from './cleanIsRoot'
import { removeEmptyChildren } from './removeEmptyChildren'
import type { MyRouteObject, PageConfig, PageStringType } from './types'
import { hasDuplicateProperty, replaceBracketsWithColon } from './utils'

const PATH_REPLACEMENTS: Record<string, string> = {
  '/home': '/',
  '/root': '/'
}

const cachedLazyComponents: Record<
  string,
  LazyExoticComponent<ComponentType<unknown>>
> = {}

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

const createPageString = (pagesString: PageStringType): PageStringType => {
  return Object.fromEntries(
    Object.entries(pagesString).map(([key, value]) => [
      key.includes('index.tsx') ? key.replace('index.tsx', 'index.ts') : key,
      value
    ])
  )
}

const routerLazyLoadingFn = (
  Element: LazyExoticComponent<ComponentType<unknown>>,
  LoadingElement?: (() => JSX.Element) | true
) => (
  <Suspense
    fallback={
      LoadingElement === true ? (
        <>loading...</>
      ) : LoadingElement ? (
        <LoadingElement />
      ) : null
    }
  >
    <Element />
  </Suspense>
)

const getConfigFileName = (pagePath: string): string => {
  if (pagePath.endsWith('.tsx')) {
    return pagePath.slice(0, -4) + '.config.ts'
  }
  return pagePath.replace('index.ts', 'index.config.ts')
}

const formatPageModule = (
  pagesString: PageStringType,
  pagesModule: Record<string, PageConfig>
): [string, PageConfig][] => {
  return Object.keys(pagesString).map(page => {
    const configKey = getConfigFileName(page)
    return [configKey, pagesModule[configKey] || {}]
  })
}

const normalizePath = (pathStr: string): string => {
  if (PATH_REPLACEMENTS[pathStr]) {
    return PATH_REPLACEMENTS[pathStr]
  }

  const lowerPath = pathStr.toLowerCase()
  if (lowerPath === '/notfound' || pathStr === '/404') {
    return '/*'
  }

  return pathStr
}

const getCompPathFromConfig = (configPath: string): string => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    if (fileName === 'index') {
      return configPath.replace('index.config.ts', 'index.ts')
    }
    return configPath.slice(0, -10) + '.tsx'
  }
  return configPath.replace('index.config.ts', 'index.ts')
}

const getRawPathFromConfig = (configPath: string): string => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    const dirPath = getDirname(configPath).replace('/src/pages', '')
    if (fileName === 'index') {
      return dirPath || '/'
    }
    return dirPath ? `${dirPath}/${fileName}` : `/${fileName}`
  }
  return (
    configPath.replace('/src/pages', '').replace('/index.config.ts', '') || '/'
  )
}

const createBaseRoutes = () => {
  const pagesString = createPageString({
    ...import.meta.glob('/src/pages/**/index.ts'),
    ...import.meta.glob('/src/pages/**/*.tsx')
  } as PageStringType)

  const pagesModule: Record<string, PageConfig> = {
    ...import.meta.glob('/src/pages/**/*.config.ts', {
      eager: true,
      import: 'default'
    })
  }

  const result: (MyRouteObject & { isRoot?: boolean })[] = []

  for (const [pagePath, page] of formatPageModule(pagesString, pagesModule)) {
    const compPath = getCompPathFromConfig(pagePath)

    if (!pagesString[compPath]) continue

    const rawPath = page?.path || getRawPathFromConfig(pagePath) || '/'
    const processedPath = replaceBracketsWithColon(rawPath)
    const routePath = normalizePath(processedPath)

    let Component: MyRouteObject['Component']
    if (page?.Component) {
      Component = page.Component
    } else {
      if (!cachedLazyComponents[compPath]) {
        cachedLazyComponents[compPath] = lazy(pagesString[compPath])
      }
      Component = () =>
        routerLazyLoadingFn(cachedLazyComponents[compPath], page?.loading)
    }

    result.push({
      ...page,
      path: routePath,
      type: page?.type,
      isRoot: processedPath === '/root',
      Component
    })
  }

  return result
}

const processRoute = (route: MyRouteObject): MyRouteObject =>
  cleanIsRoute(removeEmptyChildren(route))

const processRoutes = (routes: MyRouteObject[]): MyRouteObject[] =>
  buildRouteTree(routes).map(processRoute)

const handleRootRoute = (routes: (MyRouteObject & { isRoot?: boolean })[]) => {
  let rootRoute: MyRouteObject | undefined
  let homeRoute: MyRouteObject | undefined
  let notFoundRoute: MyRouteObject | undefined
  const filteredRoutes: MyRouteObject[] = []

  for (const route of routes) {
    if (route.isRoot) {
      if (rootRoute)
        throw new Error('There cannot be multiple root routes in a route')
      rootRoute = route
    } else if (route.path === '/') {
      homeRoute = route
    } else if (route.path === '/*') {
      notFoundRoute = route
    } else {
      filteredRoutes.push(route)
    }
  }

  if (hasDuplicateProperty(filteredRoutes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  const children = [
    homeRoute && { ...homeRoute, index: true },
    ...processRoutes(filteredRoutes)
  ].filter((route): route is NonNullable<typeof route> => Boolean(route))

  const result: MyRouteObject[] = []

  if (rootRoute) {
    result.push(cleanIsRoute({ ...rootRoute, children }))
  }

  if (notFoundRoute) {
    result.push(cleanIsRoute(notFoundRoute))
  }

  return result
}

const formatRoutes = (routes: (MyRouteObject & { isRoot?: boolean })[]) => {
  if (routes.some(r => r.isRoot)) return handleRootRoute(routes)

  if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return processRoutes(routes)
}

const getRoutes = () => {
  const baseRoutes = createBaseRoutes()
  const formattedRoutes = formatRoutes(baseRoutes) as RouteObject[]
  return formattedRoutes
}

export const routes = getRoutes()
