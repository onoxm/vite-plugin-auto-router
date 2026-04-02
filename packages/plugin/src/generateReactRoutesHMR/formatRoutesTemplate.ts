export const formatRoutesTemplate = (useTs: boolean, keepRoot: boolean) => {
  return `
const processRoute = ${useTs ? '(route: MyRouteObject): MyRouteObject' : '(route)'} =>
  ${keepRoot ? 'removeEmptyChildren(route)' : 'cleanIsRoot(removeEmptyChildren(route))'}

const processRoutes = ${useTs ? '(routes: MyRouteObject[]): MyRouteObject[]' : '(routes)'} =>
  buildRouteTree(routes).map(processRoute)

${
  keepRoot
    ? ''
    : `const handleRootRoute = ${useTs ? '(routes: (MyRouteObject & { isRoot?: boolean })[])' : '(routes)'} => {
  let rootRoute${useTs ? ': MyRouteObject | undefined' : ' = undefined'}
  let homeRoute${useTs ? ': MyRouteObject | undefined' : ' = undefined'}
  let notFoundRoute${useTs ? ': MyRouteObject | undefined' : ' = undefined'}
  const filteredRoutes${useTs ? ': MyRouteObject[]' : ''} = []

  for (const route of routes) {
    if (route.isRoot) {
      if (rootRoute)
        throw new Error('There cannot be multiple root routes in a route')
      rootRoute = route
    } else if (route.path === '/') {
      homeRoute = route
    } else if (route.path === '/*') {
      notFoundRoute = route
    } else {
      filteredRoutes.push(route)
    }
  }

  if (hasDuplicateProperty(filteredRoutes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  const children = [
    homeRoute && { ...homeRoute, index: true },
    ...processRoutes(filteredRoutes)
  ].filter(${useTs ? '(route): route is NonNullable<typeof route> => Boolean(route)' : 'Boolean'})

  const result${useTs ? ': MyRouteObject[]' : ''} = []

  if (rootRoute) {
    result.push(cleanIsRoot({ ...rootRoute, children }))
  }

  if (notFoundRoute) {
    result.push(cleanIsRoot(notFoundRoute))
  }

  return result
}

`
}const formatRoutes = (
  routes${useTs ? `: ${keepRoot ? 'MyRouteObject' : '(MyRouteObject & { isRoot?: boolean })'}[]` : ''}
) => {
  ${
    keepRoot
      ? ''
      : `if (routes.some(r => r.isRoot)) return handleRootRoute(routes)

  `
  }if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return processRoutes(routes)
}`
}
