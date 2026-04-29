export const getRoutesTemplate = () => {
  return `
const getRoutes = () => {
  const baseRoutes = createBaseRoutes()
  return replacePaths(formatRoutes(baseRoutes))
}

export const routes = getRoutes()`
}
