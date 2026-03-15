import type { MyRouteObject } from './types'

export const removeEmptyChildren = (route: MyRouteObject): MyRouteObject => {
  if (!route.children?.length) {
    const { children, ...rest } = route
    return rest
  }

  const hasIndexRoute = route.children.some(
    child => child.path === '' || child.path === '/'
  )

  const routeType = route.type || 'single'

  if (routeType === 'wrap') {
    const { children, ...rest } = route
    return { ...rest, children: children.map(removeEmptyChildren) }
  }

  if (routeType === 'single' || (!hasIndexRoute && route.component)) {
    const { path, component, type, ...rest } = route
    return {
      path,
      children: [
        { path: '', component, ...rest } as MyRouteObject,
        ...route.children.map(removeEmptyChildren)
      ]
    }
  }

  if (hasIndexRoute) {
    const { path, ...rest } = route
    const updatedChildren = route.children.map(child =>
      child.path === '' || child.path === '/' ? { ...rest, ...child } : child
    )
    return { path, children: updatedChildren.map(removeEmptyChildren) }
  }

  return { ...route, children: route.children.map(removeEmptyChildren) }
}
