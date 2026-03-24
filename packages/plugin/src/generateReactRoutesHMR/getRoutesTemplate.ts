export const getRoutesTemplate = (useTs: boolean) => {
  return `
const getRoutes = () => {
  const baseRoutes = createBaseRoutes()
  const formattedRoutes = formatRoutes(baseRoutes)${useTs ? ' as RouteObject[]' : ''}
  return formattedRoutes
}

export const routes = getRoutes()`
}
