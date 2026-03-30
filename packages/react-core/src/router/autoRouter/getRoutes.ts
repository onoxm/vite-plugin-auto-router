import type { RouteObject } from 'react-router-dom'
import { createBaseRoutes } from './createBaseRoutes'
import { formatRoutes } from './formatRoutes'

const getRoutes = () => {
  const baseRoutes = createBaseRoutes()
  const formattedRoutes = formatRoutes(baseRoutes) as RouteObject[]
  return formattedRoutes
}

export const routes = getRoutes()
