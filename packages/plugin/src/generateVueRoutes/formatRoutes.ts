import { hasDuplicateProperty } from '../utils'
import type { MyRouteObject } from './types'
import { buildRouteTree } from './buildRouteTree'
import { cleanIsRoot } from './cleanIsRoot'
import { removeEmptyChildren } from './removeEmptyChildren'

const processRoute = (route: MyRouteObject): MyRouteObject =>
  cleanIsRoot(removeEmptyChildren(route))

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
    } else if (route.path === '/:pathMatch(.*)*') {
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
    result.push(cleanIsRoot({ ...rootRoute, children }))
  }

  if (notFoundRoute) {
    result.push(cleanIsRoot(notFoundRoute))
  }

  return result
}

export const formatRoutes = (
  routes: (MyRouteObject & { isRoot?: boolean })[]
) => {
  if (routes.some(r => r.isRoot)) return handleRootRoute(routes)

  if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return processRoutes(routes)
}
