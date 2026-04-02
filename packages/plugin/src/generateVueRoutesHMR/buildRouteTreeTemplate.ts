export const buildRouteTreeTemplate = (useTs: boolean, keepRoot: boolean) => {
  return `
const buildRouteTree = ${
    useTs
      ? `(
  routes: MyRouteObject[],
  removeLeadingSlash: boolean = false
)`
      : '(routes, removeLeadingSlash)'
  } => {
  const routeMap = new Map${useTs ? `<string, ${keepRoot ? 'MyRouteObject' : 'MyRouteObject & { isRoot?: boolean }'}>` : ''}()
  const rootRoutes${useTs ? ': MyRouteObject[]' : ''} = []

  const sortedRoutes = [...routes].sort((a, b) => a.path.length - b.path.length)

  for (const route of sortedRoutes) {
    let path = route.path
    if (removeLeadingSlash && path.startsWith('/')) {
      path = path.slice(1)
    }
    routeMap.set(path, { ...route, path, children: [] })
  }

  for (const [path, route] of routeMap) {
    const slashIndex = path.lastIndexOf('/')

    if (slashIndex <= 0) {
      ${
        keepRoot
          ? 'rootRoutes.push(route)'
          : `const { isRoot, ...rest } = route
      rootRoutes.push(rest)`
      }
      continue
    }

    const parentPath = path.slice(0, slashIndex)
    const parentRoute = routeMap.get(parentPath)

    if (parentRoute) {
      const relativePath = path.slice(slashIndex + 1)
      const childRoute = { ...route, path: relativePath }
      parentRoute.children${useTs ? '!' : ''}.push(childRoute)
    } else {
      ${
        keepRoot
          ? 'rootRoutes.push(route)'
          : `const { isRoot, ...rest } = route
      rootRoutes.push(rest)`
      }
    }
  }

  return rootRoutes
}
`
}
