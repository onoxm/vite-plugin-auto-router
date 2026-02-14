import type { MyRouteObject } from './types'

// 构建路由树
export const buildRouteTree = (
  routes: MyRouteObject[],
  removeLeadingSlash: boolean = false
) => {
  const routeMap: Record<string, MyRouteObject & { isRoot?: boolean }> = {}

  // 按路径长度排序路由
  const sortedRoutes = [...routes].sort((a, b) => a.path.length - b.path.length)

  // 格式化路由路径
  const formatRoutes = removeLeadingSlash
    ? sortedRoutes.map(s => ({ ...s, path: s.path.replace('/', '') }))
    : sortedRoutes

  // 初始化路由映射
  for (const route of formatRoutes) {
    routeMap[route.path] = { ...route, children: [] }
  }

  const rootRoutes: MyRouteObject[] = []

  for (const route of formatRoutes) {
    const path = route.path

    // 处理根路径或一级路径
    if (path === '/' || !path.includes('/')) {
      const route = routeMap[path]
      if (route) {
        const { isRoot, ...rest } = route
        rootRoutes.push(rest)
      }
      continue
    }

    const pathParts = path.split('/').filter(Boolean)
    if (pathParts.length <= 1) {
      const route = routeMap[path]
      if (route) {
        const { isRoot, ...rest } = route
        rootRoutes.push(rest)
      }
      continue
    }

    // 构建父路径并查找父路由
    const parentPath = `/${pathParts.slice(0, -1).join('/')}`
    const parentRoute = routeMap[parentPath]

    if (parentRoute) {
      // 创建子路由
      const relativePath = pathParts[pathParts.length - 1]
      const childRoute = {
        ...routeMap[path],
        path: relativePath || '' // 确保path不是undefined
      }
      parentRoute.children?.push(childRoute)
    } else {
      const route = routeMap[path]
      if (route) {
        const { isRoot, ...rest } = route
        rootRoutes.push(rest)
      }
    }
  }

  return rootRoutes
}
