import type { MyRouteObject } from './types'

export const removeEmptyChildren = (route: MyRouteObject): MyRouteObject => {
  const { children } = route

  if (!children?.length) {
    const { children: _, ...rest } = route
    return rest
  }

  const processedChildren = children.map(removeEmptyChildren)

  if (route.type === 'wrap') {
    return { ...route, children: processedChildren }
  }

  const { path, component, type, children: _, ...rest } = route

  if (!component) {
    return { path, ...rest, children: processedChildren }
  }

  return {
    path,
    children: [
      { path: '', component, ...rest } as MyRouteObject,
      ...processedChildren
    ]
  }
}
