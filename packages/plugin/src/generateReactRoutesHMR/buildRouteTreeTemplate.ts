export const buildRouteTreeTemplate = (useTs: boolean) => {
  return `
const processSingleRoute = ${useTs ? '(route: MyRouteObject): MyRouteObject' : '(route)'} => {
  if (route.index) {
    return route
  }

  if (route.type !== 'wrap') {
    const { path: routePath, children, ...extraProps } = route
    const hasExtraProps = Object.keys(extraProps).length > 0

    if (hasExtraProps) {
      const indexRoute${useTs ? ': MyRouteObject' : ''} = {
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
      parentRoute.children${useTs ? '!' : ''}.push(currentRoute)
    } else {
      rootRoutes.push(currentRoute)
    }
  }

  return rootRoutes
}

const buildRouteTree = ${useTs ? '(routes: MyRouteObject[]): MyRouteObject[]' : '(routes)'} => {
  const treeStructure = buildTreeStructure(routes)
  return formatRouteTree(treeStructure)
}`
}
