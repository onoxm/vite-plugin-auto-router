export const createRoutesTemplate = (
  pagesDir: string,
  useTs: boolean,
  lazy: boolean,
  keepHome: boolean,
  keepRoot: boolean
) => {
  return `
const pathCache = new Map${useTs ? '<string, { compPath: string; basePath: string }>' : ''}()
const basenameCache = new Map${useTs ? '<string, string>' : ''}()

const replacePaths = ${useTs ? '(routes: MyRouteObject[]): RouteRecordRaw[]' : '(routes)'} => {
  return routes.map(route => {
    if (!('replacePath' in route) && !route.children?.length) {
      return route${useTs ? ' as RouteRecordRaw' : ''}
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
      ${useTs ? ';(newRoute as MyRouteObject)' : 'newRoute'}.children = replacePaths(children)
    }

    return newRoute${useTs ? ' as RouteRecordRaw' : ''}
  })
}

const normalizePagePath = ${useTs ? '(key: string): string' : '(key)'} => {
  if (key.includes('index.vue')) return key.replace('index.vue', 'index.${useTs ? 'ts' : 'js'}')
  if (key.includes('root.vue')) return key.replace('root.vue', 'root/index.${useTs ? 'ts' : 'js'}')
  if (key.includes('404.vue')) return key.replace('404.vue', '404/index.${useTs ? 'ts' : 'js'}')
  if (key.toLowerCase().includes('notfound.vue'))
    return key.toLowerCase().replace('notfound.vue', 'notfound/index.${useTs ? 'ts' : 'js'}')
  return key
}

const getBasename = ${useTs ? '(filePath: string, ext?: string): string' : '(filePath, ext)'} => {
  const cacheKey = ext ? filePath + ':' + ext : filePath
  if (basenameCache.has(cacheKey)) {
    return basenameCache.get(cacheKey)${useTs ? '!' : ''}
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

const getDirname = ${useTs ? '(filePath: string): string' : '(filePath)'} => {
  const parts = filePath.split('/')
  parts.pop()
  return parts.join('/')
}

const getPathsFromConfig = ${useTs ? '(configPath: string)' : '(configPath)'} => {
  const cacheKey = configPath
  if (pathCache.has(cacheKey)) {
    return pathCache.get(cacheKey)${useTs ? '!' : ''}
  }

  let compPath${useTs ? ': string' : " = ''"}
  let basePath${useTs ? ': string' : " = ''"}

  if (configPath.endsWith('.config.${useTs ? 'ts' : 'js'}')) {
    const fileName = getBasename(configPath, '.config.${useTs ? 'ts' : 'js'}')
    const dirPath = getDirname(configPath).replace('/${pagesDir}', '')

    if (fileName === 'index') {
      compPath = configPath.replace('index.config.${useTs ? 'ts' : 'js'}', 'index.${useTs ? 'ts' : 'js'}')
      basePath = dirPath || '/'
    } else {
      compPath = configPath.slice(0, -10) + '.vue'
      basePath = dirPath ? dirPath + '/' + fileName : '/' + fileName
    }
  } else {
    compPath = configPath.replace('index.config.${useTs ? 'ts' : 'js'}', 'index.${useTs ? 'ts' : 'js'}')
    basePath =
      configPath.replace('/${pagesDir}', '').replace('/index.config.${useTs ? 'ts' : 'js'}', '') ||
      '/'
  }

  const result = { compPath, basePath }
  pathCache.set(cacheKey, result)
  return result
}

const formatPath = ${useTs ? '(path: string): string' : '(path)'} => {
  const lowerPath = path.toLowerCase()
  ${
    keepHome
      ? ''
      : `if (lowerPath === '/home') return '/'
  `
  }if (lowerPath === '/notfound' || path === '/404') return '/:pathMatch(.*)*'
  return path.replace('/index.${useTs ? 'ts' : 'js'}', '') || '/'
}

const getConfigFileName = ${useTs ? '(pagePath: string): string' : '(pagePath)'} => {
  if (pagePath.endsWith('.vue')) {
    return pagePath.slice(0, -4) + '.config.${useTs ? 'ts' : 'js'}'
  }
  return pagePath.replace('index.${useTs ? 'ts' : 'js'}', 'index.config.${useTs ? 'ts' : 'js'}')
}

const createBaseRoutes = ()${useTs ? ': MyRouteObject[]' : ''} => {
  const pagesComponent = Object.fromEntries(
    Object.entries({
      ...import.meta.glob('/${pagesDir}/**/index.vue'${lazy ? '' : ", { eager: true, import: 'default' }"}),
      ...import.meta.glob('/${pagesDir}/*.vue'${lazy ? '' : ", { eager: true, import: 'default' }"})
    }${useTs ? ' as PagesComponentType' : ''}).map(([key, value]) => [
      normalizePagePath(key),
      value
    ])
  )

  const pagesModule${useTs ? ': Record<string, PageConfig>' : ''} = import.meta.glob(
    '/${pagesDir}/**/*.config.${useTs ? 'ts' : 'js'}',
    { eager: true, import: 'default' }
  )

  const result${useTs ? `: ${keepRoot ? 'MyRouteObject' : '(MyRouteObject & { isRoot?: boolean })'}[]` : ''} = []

  for (const pagePath of Object.keys(pagesComponent)) {
    const configPath = getConfigFileName(pagePath)
    const content = pagesModule[configPath] || {}
    const { compPath, basePath } = getPathsFromConfig(configPath)
    const path = replaceBracketsWithColon(basePath || '/')
    const name = path.split('/').filter(Boolean).join('-') || 'index'

    const { path: replacePath, ...rest } = content
    const formattedPath = formatPath(path)

    result.push(
      Object.assign(
        {
          path: formattedPath,
          name,
          component: pagesComponent[compPath],
          ${
            keepRoot
              ? ''
              : `isRoot: path === '/__root__',
          `
          }...rest
        },
        replacePath ? { replacePath } : {}
      )
    )
  }

  return result
}

const processRoutes = ${
    useTs
      ? `(
  routes: MyRouteObject[],
  removeLeadingSlash = false
): MyRouteObject[]`
      : '(routes, removeLeadingSlash)'
  } =>
  ${
    keepRoot
      ? `buildRouteTree(routes, removeLeadingSlash)
    .map(removeEmptyChildren)`
      : `buildRouteTree(routes, removeLeadingSlash)
    .map(removeEmptyChildren)
    .map(cleanIsRoot)`
  }

${
  keepRoot
    ? ''
    : `const handleRootRoute = ${
        useTs
          ? `(
  routes: (MyRouteObject & { isRoot?: boolean })[]
): MyRouteObject[]`
          : '(routes)'
      } => {
  let rootRoute${useTs ? ': (MyRouteObject & { isRoot?: boolean }) | undefined' : ' = undefined'}
  let homeRoute${useTs ? ': MyRouteObject | undefined' : ' = undefined'}
  let notFoundRoute${useTs ? ': MyRouteObject | undefined' : ' = undefined'}
  const filteredRoutes${useTs ? ': (MyRouteObject & { isRoot?: boolean })[]' : ''} = []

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

  const processedRoutes${useTs ? ': (MyRouteObject & { isRoot?: boolean })[]' : ''} = []

  if (rootRoute) {
    const children = [
      homeRoute && { ...homeRoute, path: '' },
      ...processRoutes(filteredRoutes, true)
    ].filter(Boolean)${useTs ? ' as MyRouteObject[]' : ''}
    processedRoutes.push({ ...rootRoute, path: '/', children })
  }

  if (notFoundRoute) processedRoutes.push(notFoundRoute)

  return ${keepRoot ? 'processedRoutes' : 'processedRoutes.map(cleanIsRoot)'}
}

`
}const createRoutes = ()${useTs ? ': RouteRecordRaw[]' : ''} => {
  const routes = createBaseRoutes()

  ${
    keepRoot
      ? ''
      : `if (routes.some((r${useTs ? ': MyRouteObject & { isRoot?: boolean }' : ''}) => r.isRoot))
    return replacePaths(handleRootRoute(routes))

  `
  }if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return replacePaths(processRoutes(routes))
}
`
}
