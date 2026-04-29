import type { RouteObject } from 'react-router'
import type { MyRouteObject } from './types'

export const replacePaths = (routes: MyRouteObject[]): RouteObject[] => {
  return routes.map(route => {
    if (!('replacePath' in route) && !route.children?.length) {
      return route as RouteObject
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
      ;(newRoute as RouteObject).children = replacePaths(
        children as MyRouteObject[]
      ) as RouteObject[]
    }

    return newRoute as RouteObject
  })
}
