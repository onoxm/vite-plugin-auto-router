import type { MyRouteObject } from './types'

type RouteWithIsRoot = MyRouteObject & { isRoot?: boolean }

export const cleanIsRoute = (route: RouteWithIsRoot): MyRouteObject => {
  const hasExtraProps = 'isRoot' in route || 'type' in route

  if (!hasExtraProps) {
    if (!route.children?.length) return route
    return {
      ...route,
      children: route.children.map(cleanIsRoute)
    }
  }

  const { isRoot, type, children, ...rest } = route as RouteWithIsRoot & {
    type?: unknown
  }

  if (!children?.length) return rest

  return {
    ...rest,
    children: children.map(cleanIsRoute)
  }
}
