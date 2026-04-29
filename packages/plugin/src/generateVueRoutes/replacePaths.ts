import type { RouteRecordRaw } from 'vue-router'
import type { MyRouteObject } from './types'

export const replacePaths = (routes: MyRouteObject[]): RouteRecordRaw[] => {
  return routes.map(route => {
    if (!('replacePath' in route) && !route.children?.length) {
      return route as RouteRecordRaw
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
      ;(newRoute as RouteRecordRaw).children = replacePaths(
        children as MyRouteObject[]
      ) as RouteRecordRaw[]
    }

    return newRoute as RouteRecordRaw
  })
}
