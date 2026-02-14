import type { MyRouteObject } from './types'

const processChildren = (children: MyRouteObject[]): MyRouteObject[] =>
  children.map(removeEmptyChildren)

export const removeEmptyChildren = (route: MyRouteObject): MyRouteObject => {
  const { children } = route

  if (!children?.length) {
    const { children: _, ...rest } = route
    return rest
  }

  const routeType = route.type || 'single'

  if (routeType === 'wrap') {
    return { ...route, children: processChildren(children) }
  }

  const { path, Component, type, children: _, ...rest } = route

  if (!Component) {
    return { path, ...rest, children: processChildren(children) }
  }

  return {
    path,
    children: [
      { index: true, Component, ...rest } as MyRouteObject,
      ...processChildren(children)
    ]
  }
}
