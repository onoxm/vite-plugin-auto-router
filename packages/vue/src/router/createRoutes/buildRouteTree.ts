import type { MyRouteObject } from './types'

export const buildRouteTree = (
  routes: MyRouteObject[],
  removeLeadingSlash: boolean = false
) => {
  const routeMap = new Map<string, MyRouteObject & { isRoot?: boolean }>()
  const rootRoutes: MyRouteObject[] = []

  const sortedRoutes = routes.length > 1 
    ? [...routes].sort((a, b) => a.path.length - b.path.length)
    : routes

  for (const route of sortedRoutes) {
    let path = route.path
    if (removeLeadingSlash && path.startsWith('/')) {
      path = path.slice(1)
    }
    routeMap.set(path, { ...route, path, children: [] })
  }

  for (const [path, route] of routeMap) {
    const slashIndex = path.lastIndexOf('/')
    
    if (slashIndex <= 0) {
      const { isRoot, ...rest } = route
      rootRoutes.push(rest)
      continue
    }

    const parentPath = path.slice(0, slashIndex)
    const parentRoute = routeMap.get(parentPath)

    if (parentRoute) {
      const relativePath = path.slice(slashIndex + 1)
      const childRoute = { ...route, path: relativePath }
      parentRoute.children!.push(childRoute)
    } else {
      const { isRoot, ...rest } = route
      rootRoutes.push(rest)
    }
  }

  return rootRoutes
}
