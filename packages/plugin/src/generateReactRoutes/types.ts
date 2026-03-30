import type { RouteObject } from 'react-router-dom'

export interface MyRouteObject extends Omit<RouteObject, 'path' | 'children'> {
  path: string
  type?: 'single' | 'wrap'
  children?: MyRouteObject[]
}

export type PageConfig = Partial<Omit<MyRouteObject, 'path' | 'children'>>

export interface CachedRoute {
  path: string
  componentName: string
}
