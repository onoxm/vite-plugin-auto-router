import type { MyRouteObject } from './types'

const processSingleRoute = (route: MyRouteObject): MyRouteObject => {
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

const formatRouteTree = (routes: MyRouteObject[]): MyRouteObject[] => {
  return routes.map(processSingleRoute)
}

const buildTreeStructure = (routes: MyRouteObject[]): MyRouteObject[] => {
  const routeMap = new Map<string, MyRouteObject>()
  const rootRoutes: MyRouteObject[] = []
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

export const buildRouteTree = (routes: MyRouteObject[]): MyRouteObject[] => {
  const treeStructure = buildTreeStructure(routes)
  return formatRouteTree(treeStructure)
}
