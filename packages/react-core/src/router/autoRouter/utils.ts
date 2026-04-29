import type { RouteObject } from 'react-router'
import type { MyRouteObject } from './types'

export const hasDuplicateProperty = <T>(items: T[], propName: keyof T) => {
  const seenValues = new Set()
  return items.some(item => {
    if (seenValues.has(item[propName])) {
      return true // 发现重复值
    }
    seenValues.add(item[propName])
    return false
  })
}

export const replaceBracketsWithColon = (str: string) => {
  // 使用正则表达式匹配 [uid] 并替换成 :uid
  return str.replace(/\[([^\]]+)\]/g, ':$1').replace('.tsx', '')
}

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
      ;(newRoute as MyRouteObject).children = replacePaths(
        children
      ) as MyRouteObject[]
    }

    return newRoute as RouteObject
  })
}
