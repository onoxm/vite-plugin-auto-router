import { createBaseRoutes } from './createBaseRoutes'
import { formatRoutes } from './formatRoutes'
import { replacePaths } from './utils'

const getRoutes = () => {
  const baseRoutes = createBaseRoutes()
  return replacePaths(formatRoutes(baseRoutes))
}

export const routes = getRoutes()
