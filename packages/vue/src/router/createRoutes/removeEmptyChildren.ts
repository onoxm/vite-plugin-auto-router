import type { MyRouteObject } from './types'

// 移除空的children属性
export const removeEmptyChildren = (route: MyRouteObject): MyRouteObject => {
  // 如果路由没有子路由，直接移除 children 属性
  if (!route.children?.length) {
    const { children, ...rest } = route
    return rest
  }

  // 检查是否存在 index 路由
  const hasIndexRoute = route.children.some(
    child => child.path === '' || child.path === '/'
  )

  // 根据type属性处理路由格式，如果type为空则按single处理
  const routeType = route.type || 'single'

  if (routeType === 'single') {
    // type为single时，将当前路由组件转换为index子路由
    const { path, children, component, type, ...rest } = route
    const processedChildren = [
      { path: '', component, ...rest } as MyRouteObject,
      ...children.map(removeEmptyChildren)
    ]

    const result: MyRouteObject = { path }
    if (processedChildren.length > 0) {
      result.children = processedChildren
    }
    return result
  } else if (routeType === 'wrap') {
    // type为wrap时，保持当前路由组件，并将子路由作为常规子路由
    const processedChildren = route.children.map(removeEmptyChildren)
    const result: MyRouteObject = { ...route }
    if (processedChildren.length > 0) {
      result.children = processedChildren
    }
    return result
  }

  // 默认行为（向后兼容）
  // 如果没有 index 路由但当前路由有 Component，则创建一个新的 index 路由
  if (!hasIndexRoute && route.component) {
    const { path, children, component, ...rest } = route
    const processedChildren = [
      { path: '', component, ...rest } as MyRouteObject,
      ...children.map(removeEmptyChildren)
    ]

    const result: MyRouteObject = { path }
    if (processedChildren.length > 0) {
      result.children = processedChildren
    }
    return result
  }

  // 如果有 index 路由，则将父路由属性合并到 index 子路由中
  if (hasIndexRoute) {
    const { path, children, ...rest } = route
    const updatedChildren = children.map(child => {
      if (child.path === '' || child.path === '/') {
        // 将父路由属性合并到 index 子路由中，子路由属性优先
        return {
          ...rest,
          ...child
        }
      }
      return child
    })

    const processedChildren = updatedChildren.map(removeEmptyChildren)
    const result: MyRouteObject = { path }
    if (processedChildren.length > 0) {
      result.children = processedChildren
    }
    return result
  }

  // 其他情况，递归处理子路由
  const processedChildren = route.children.map(removeEmptyChildren)
  const result: MyRouteObject = { ...route }
  if (processedChildren.length > 0) {
    result.children = processedChildren
  }
  return result
}
