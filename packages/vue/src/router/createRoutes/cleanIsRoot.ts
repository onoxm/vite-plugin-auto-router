import type { MyRouteObject } from './types'

// 添加一个新的函数用于清理路由对象，移除 isRoot 属性
export const cleanIsRoot = (
  route: MyRouteObject & { isRoot?: boolean }
): MyRouteObject => {
  const { isRoot, type, children, ...cleanedRoute } = route

  const result: MyRouteObject = { ...cleanedRoute }

  if (children && children.length > 0) {
    result.children = children.map(cleanIsRoot)
  }

  return result
}
