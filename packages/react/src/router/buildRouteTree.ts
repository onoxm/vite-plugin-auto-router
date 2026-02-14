import type { MyRouteObject } from './types'

export const buildRouteTree = (routes: MyRouteObject[]): MyRouteObject[] => {
  const routeMap = new Map<string, MyRouteObject>()
  const rootRoutes: MyRouteObject[] = []
  const pathPartsCache = new Map<string, string[]>()

  const getPathParts = (path: string): string[] => {
    let parts = pathPartsCache.get(path)
    if (parts === undefined) {
      parts = path === '/' ? [] : path.split('/').filter(Boolean)
      pathPartsCache.set(path, parts)
    }
    return parts
  }

  const sortedRoutes = routes
    .slice()
    .sort((a, b) => a.path.length - b.path.length)

  for (const route of sortedRoutes) {
    routeMap.set(route.path, { ...route, children: [] })
  }

  for (const route of sortedRoutes) {
    const path = route.path
    const pathParts = getPathParts(path)

    if (pathParts.length <= 1) {
      rootRoutes.push(routeMap.get(path)!)
      continue
    }

    const parentPath = '/' + pathParts.slice(0, -1).join('/')
    const parentRoute = routeMap.get(parentPath)

    if (parentRoute) {
      const currentRoute = routeMap.get(path)!
      parentRoute.children!.push({
        ...currentRoute,
        path: pathParts[pathParts.length - 1]
      })
    } else {
      rootRoutes.push(routeMap.get(path)!)
    }
  }

  return rootRoutes
}
