const createBaseRoutes = (pagesDir: string, useTs: boolean) => {
  return `const PATH_REPLACEMENTS${useTs ? ': Record<string, string>' : ''} = {
  '/home': '/',
  '/root': '/'
}

const getConfigFileName = (pagePath: string): string => {
  if (pagePath.endsWith('.tsx')) {
    return pagePath.slice(0, -4) + '.config.ts'
  }
  return pagePath.replace('index.ts', 'index.config.ts')
}

const formatPageModule = (${
    useTs
      ? `
  pageComponent: PageComponent,
  pagesModule: Record<string, PageConfig>
`
      : 'pageComponent, pagesModule'
  })${useTs ? ': [string, PageConfig][]' : ''} => {
  return Object.keys(pageComponent).map(page => {
    const configKey = getConfigFileName(page)
    return [configKey, pagesModule[configKey] || {}]
  })
}

const normalizePath = ${useTs ? '(pathStr: string): string' : '(pathStr)'} => {
  if (PATH_REPLACEMENTS[pathStr]) {
    return PATH_REPLACEMENTS[pathStr]
  }

  const lowerPath = pathStr.toLowerCase()
  if (lowerPath === '/notfound' || pathStr === '/404') {
    return '/*'
  }

  return pathStr
}

const getBasename = ${useTs ? '(filePath: string, ext?: string): string' : '(filePath, ext)'} => {
  const parts = filePath.split('/')
  const lastPart = parts[parts.length - 1]
  if (ext && lastPart.endsWith(ext)) {
    return lastPart.slice(0, -ext.length)
  }
  return lastPart
}

const getDirname = ${useTs ? '(filePath: string): string' : '(filePath)'} => {
  const parts = filePath.split('/')
  parts.pop()
  return parts.join('/')
}

const getCompPathFromConfig = ${useTs ? '(configPath: string): string' : '(configPath)'} => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    if (fileName === 'index') {
      return configPath.replace('index.config.ts', 'index.tsx')
    }
    return configPath.slice(0, -10) + '.tsx'
  }
  return configPath.replace('index.config.ts', 'index.tsx')
}

const getRawPathFromConfig = ${useTs ? '(configPath: string): string' : '(configPath)'} => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    const dirPath = getDirname(configPath).replace('/${pagesDir}', '')
    if (fileName === 'index') {
      return dirPath || '/'
    }
    return dirPath ? dirPath + '/' + fileName : '/' + fileName
  }
  return (
    configPath.replace('/${pagesDir}', '').replace('/index.config.ts', '') || '/'
  )
}

const getFileDefault = ${useTs ? '(modules: Record<string, { default: unknown }>)' : '(modules)'} => {
  const result: PageComponent | Record<string, PageConfig> = {}

  for (const [path, module] of Object.entries(modules)) {
    if ('default' in module) {
      result[path] = module.default as ComponentType<unknown> | PageConfig
    }
  }

  return result
}

const filterUnComponent = ${useTs ? `(pageComponent: PageComponent)` : '(pageComponent)'} => {
  const result: PageComponent = {}

  for (const key of Object.keys(pageComponent)) {
    if (!key.includes('.config.tsx')) {
      result[key] = pageComponent[key]
    }
  }

  return result
}

const createBaseRoutes = () => {
  const pageComponent = filterUnComponent(
    getFileDefault({
      ...import.meta.glob('/${pagesDir}/**/*.tsx', { eager: true })
    })${useTs ? ' as PageComponent' : ''}
  )

  const pagesModule = getFileDefault({
    ...import.meta.glob('/${pagesDir}/**/*.config.ts', {
      eager: true
    })
  })${useTs ? ' as Record<string, PageConfig>' : ''}

  const result${useTs ? ': (MyRouteObject & { isRoot?: boolean })[]' : ''} = []

  for (const [pagePath, page] of formatPageModule(pageComponent, pagesModule)) {
    const compPath = getCompPathFromConfig(pagePath)

    if (!pageComponent[compPath]) continue

    const rawPath = page?.path || getRawPathFromConfig(pagePath) || '/'
    const processedPath = replaceBracketsWithColon(rawPath)
    const routePath = normalizePath(processedPath)

    const Component = pageComponent[compPath]
    result.push({
      ...page,
      path: routePath,
      type: page?.type,
      isRoot: processedPath === '/root',
      element: <Component />
    })
  }

  return result
}
`
}

const createBaseRoutesLazy = (pagesDir: string, useTs: boolean) => {
  return `const PATH_REPLACEMENTS${useTs ? ': Record<string, string>' : ''} = {
  '/home': '/',
  '/root': '/'
}

const cachedLazyComponents${
    useTs
      ? `: Record<
  string,
  LazyExoticComponent<ComponentType<unknown>>
>`
      : ''
  } = {}

const getConfigFileName = (pagePath: string): string => {
  if (pagePath.endsWith('.tsx')) {
    return pagePath.slice(0, -4) + '.config.ts'
  }
  return pagePath.replace('index.ts', 'index.config.ts')
}

const formatPageModule = (${
    useTs
      ? `
  pageComponent: PageComponent,
  pagesModule: Record<string, PageConfig>
`
      : 'pageComponent, pagesModule'
  })${useTs ? ': [string, PageConfig][]' : ''} => {
  return Object.keys(pageComponent).map(page => {
    const configKey = getConfigFileName(page)
    return [configKey, pagesModule[configKey] || {}]
  })
}

const normalizePath = ${useTs ? '(pathStr: string): string' : '(pathStr)'} => {
  if (PATH_REPLACEMENTS[pathStr]) {
    return PATH_REPLACEMENTS[pathStr]
  }

  const lowerPath = pathStr.toLowerCase()
  if (lowerPath === '/notfound' || pathStr === '/404') {
    return '/*'
  }

  return pathStr
}

const getBasename = ${useTs ? '(filePath: string, ext?: string): string' : '(filePath, ext)'} => {
  const parts = filePath.split('/')
  const lastPart = parts[parts.length - 1]
  if (ext && lastPart.endsWith(ext)) {
    return lastPart.slice(0, -ext.length)
  }
  return lastPart
}

const getDirname = ${useTs ? '(filePath: string): string' : '(filePath)'} => {
  const parts = filePath.split('/')
  parts.pop()
  return parts.join('/')
}

const getCompPathFromConfig = ${useTs ? '(configPath: string): string' : '(configPath)'} => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    if (fileName === 'index') {
      return configPath.replace('index.config.ts', 'index.tsx')
    }
    return configPath.slice(0, -10) + '.tsx'
  }
  return configPath.replace('index.config.ts', 'index.tsx')
}

const getRawPathFromConfig = ${useTs ? '(configPath: string): string' : '(configPath)'} => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    const dirPath = getDirname(configPath).replace('/${pagesDir}', '')
    if (fileName === 'index') {
      return dirPath || '/'
    }
    return dirPath ? dirPath + '/' + fileName : '/' + fileName
  }
  return (
    configPath.replace('/${pagesDir}', '').replace('/index.config.ts', '') || '/'
  )
}

const getFileDefault = ${useTs ? '(modules: Record<string, { default: unknown }>)' : '(modules)'} => {
  const result: Record<string, PageConfig> = {}

  for (const [path, module] of Object.entries(modules)) {
    if ('default' in module) {
      result[path] = module.default as PageConfig
    }
  }

  return result
}

const filterUnComponent = ${useTs ? `(pageComponent: PageComponent)` : '(pageComponent)'} => {
  const result: PageComponent = {}

  for (const key of Object.keys(pageComponent)) {
    if (!key.includes('.config.tsx')) {
      result[key] = pageComponent[key]
    }
  }

  return result
}

const LazyComponent = ({
  Element,
  LoadingElement
}: {
  Element: LazyExoticComponent<ComponentType<unknown>>
  LoadingElement?: (() => JSX.Element) | true
}) => {
  return (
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
}

const createBaseRoutes = () => {
  const pageComponent = filterUnComponent({
    ...import.meta.glob('/${pagesDir}/**/*.tsx')${useTs ? ' as PageComponent' : ''}
  })

  const pagesModule = getFileDefault({
    ...import.meta.glob('/${pagesDir}/**/*.config.ts', {
      eager: true
    })
  })${useTs ? ' as Record<string, PageConfig>' : ''}

  const result${useTs ? ': (MyRouteObject & { isRoot?: boolean })[]' : ''} = []

  for (const [pagePath, page] of formatPageModule(pageComponent, pagesModule)) {
    const compPath = getCompPathFromConfig(pagePath)

    if (!pageComponent[compPath]) continue

    const rawPath = page?.path || getRawPathFromConfig(pagePath) || '/'
    const processedPath = replaceBracketsWithColon(rawPath)
    const routePath = normalizePath(processedPath)

    let Component: MyRouteObject['element']
    if (page?.element) {
      Component = page.element
    } else {
      if (!cachedLazyComponents[compPath]) {
        cachedLazyComponents[compPath] = lazy(pageComponent[compPath])
      }
      Component = <LazyComponent Element={cachedLazyComponents[compPath]} />
    }
    result.push({
      ...page,
      path: routePath,
      type: page?.type,
      isRoot: processedPath === '/root',
      element: Component
    })
  }

  return result
}
`
}

export const generateReactRoutesHMRTemplate = (
  pagesDir: string,
  lazy: boolean,
  useTs: boolean
) => {
  return `// Auto-generated by ono-auto-router${
    useTs
      ? `
${
  lazy
    ? `import {
  lazy,
  Suspense,
  type ComponentType,
  type JSX,
  type LazyExoticComponent
} from 'react'`
    : "import type { ComponentType, JSX } from 'react'"
}
import type { RouteObject } from 'react-router'

${
  lazy
    ? `type PageComponent = Record<
  string,
  () => Promise<{ default: ComponentType<unknown> }>
>`
    : 'type PageComponent = Record<string, ComponentType<unknown>>'
}

interface MyRouteObject extends Omit<RouteObject, 'path' | 'children'> {
  path: string
  type?: 'single' | 'wrap'
  children?: MyRouteObject[]
}

export interface PageConfig extends Partial<Omit<MyRouteObject, 'children'>> {
  loading?: JSX.Element | true
}
`
      : ''
  }
const hasDuplicateProperty = ${useTs ? '<T,>(items: T[], propName: keyof T)' : '(items, propName)'} => {
  const seenValues = new Set()
  return items.some(item => {
    if (seenValues.has(item[propName])) {
      return true
    }
    seenValues.add(item[propName])
    return false
  })
}

const replaceBracketsWithColon = (str: string) => {
  return str.replace(/\\[([^\\]]+)\\]/g, ':$1').replace('.tsx', '')
}

${
  useTs
    ? `
type RouteWithIsRoot = MyRouteObject & { isRoot?: boolean }
`
    : ''
}
const cleanIsRoot = ${useTs ? '(route: RouteWithIsRoot): MyRouteObject' : '(route)'} => {
  const { isRoot, type, children, ...rest } = route ${
    useTs
      ? `as RouteWithIsRoot & {
    type?: unknown
  }`
      : ''
  }

  if (!children?.length) {
    return rest
  }

  return {
    ...rest,
    children: children.map(cleanIsRoot)
  }
}

const removeEmptyChildren = ${useTs ? '(route: MyRouteObject): MyRouteObject' : '(route)'} => {
  const { children } = route

  if (!children?.length) {
    const { children: _, ...rest } = route
    return rest
  }

  const processedChildren = children.map(removeEmptyChildren)

  if (route.type === 'wrap') {
    return { ...route, children: processedChildren }
  }

  const { path, element, type, children: _, ...rest } = route

  if (!element) {
    return { path, ...rest, children: processedChildren }
  }

  return {
    path,
    children: [
      { index: true, element, ...rest } as MyRouteObject,
      ...processedChildren
    ]
  }
}

const processSingleRoute = ${useTs ? '(route: MyRouteObject): MyRouteObject' : '(route)'} => {
  if (route.index) {
    return route
  }

  if (route.type !== 'wrap') {
    const { path: routePath, children, ...extraProps } = route
    const hasExtraProps = Object.keys(extraProps).length > 0

    if (hasExtraProps) {
      const indexRoute: MyRouteObject = {
        path: '',
        index: true,
        ...extraProps
      }

      return {
        path: routePath,
        children: [indexRoute, ...(children || []).map(processSingleRoute)]
      }
    }
  }

  if (route.children) {
    return {
      ...route,
      children: route.children.map(processSingleRoute)
    }
  }

  return route
}

const formatRouteTree = ${useTs ? '(routes: MyRouteObject[]): MyRouteObject[]' : '(routes)'} => {
  return routes.map(processSingleRoute)
}

const buildTreeStructure = ${useTs ? '(routes: MyRouteObject[]): MyRouteObject[]' : '(routes)'} => {
  const routeMap = new Map${useTs ? '<string, MyRouteObject>' : ''}()
  const rootRoutes${useTs ? ': MyRouteObject[]' : ''} = []
  const pathPartsCache = new Map${useTs ? '<string, string[]>' : ''}()

  const getPathParts = ${useTs ? '(pathStr: string): string[]' : '(pathStr)'} => {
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

const buildRouteTree = ${useTs ? '(routes: MyRouteObject[]): MyRouteObject[]' : '(routes)'} => {
  const treeStructure = buildTreeStructure(routes)
  return formatRouteTree(treeStructure)
}

const processRoute = ${useTs ? '(route: MyRouteObject): MyRouteObject' : '(route)'} => cleanIsRoot(removeEmptyChildren(route))

const processRoutes = ${useTs ? '(routes: MyRouteObject[]): MyRouteObject[]' : '(routes)'} => buildRouteTree(routes).map(processRoute)

const handleRootRoute = ${useTs ? '(routes: (MyRouteObject & { isRoot?: boolean })[])' : '(routes)'} => {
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

  const result${useTs ? ': MyRouteObject[]' : ''} = []

  if (rootRoute) {
    result.push(cleanIsRoot({ ...rootRoute, children }))
  }

  if (notFoundRoute) {
    result.push(cleanIsRoot(notFoundRoute))
  }

  return result
}

const formatRoutes = ${useTs ? '(routes: (MyRouteObject & { isRoot?: boolean })[])' : '(routes)'} => {
  if (routes.some(r => r.isRoot)) return handleRootRoute(routes)

  if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return processRoutes(routes)
}

${lazy ? createBaseRoutesLazy(pagesDir, useTs) : createBaseRoutes(pagesDir, useTs)}

const getRoutes = () => {
  const baseRoutes = createBaseRoutes()
  const formattedRoutes = formatRoutes(baseRoutes)${useTs ? ' as RouteObject[]' : ''}
  return formattedRoutes
}

export const routes = getRoutes()
`
}
