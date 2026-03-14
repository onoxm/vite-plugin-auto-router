import type { MyRouteObject } from './types'

type RouteWithIsRoot = MyRouteObject & { isRoot?: boolean }

export const cleanIsRoot = (route: RouteWithIsRoot): MyRouteObject => {
  const { isRoot, type, children, ...rest } = route as RouteWithIsRoot & {
    type?: unknown
  }

  if (!children?.length) {
    return rest
  }

  return {
    ...rest,
    children: children.map(cleanIsRoot)
  }
}
