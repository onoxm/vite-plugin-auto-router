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
  let processedChildren = route.children.map(removeEmptyChildren)

  if (routeType === 'single') {
    const { path, component, type, ...rest } = route
    return {
      path,
      children: [
        { path: '', component, ...rest } as MyRouteObject,
        ...processedChildren
      ]
    }
  }

  if (routeType === 'wrap') {
    const { children, ...rest } = route
    return { ...rest, children: processedChildren }
  }

  if (!hasIndexRoute && route.component) {
    const { path, component, ...rest } = route
    return {
      path,
      children: [
        { path: '', component, ...rest } as MyRouteObject,
        ...processedChildren
      ]
    }
  }

  if (hasIndexRoute) {
    const { path, ...rest } = route
    const updatedChildren = route.children.map(child =>
      child.path === '' || child.path === '/' ? { ...rest, ...child } : child
    )
    processedChildren = updatedChildren.map(removeEmptyChildren)
    return { path, children: processedChildren }
  }

  return { ...route, children: processedChildren }
}
