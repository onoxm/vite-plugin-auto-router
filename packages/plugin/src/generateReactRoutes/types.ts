import type { RouteObject } from 'react-router'

export interface MyRouteObject extends Omit<RouteObject, 'path' | 'children'> {
  path: string
  type?: 'single' | 'wrap'
  replacePath?: string
  children?: MyRouteObject[]
}

export type PageConfig = Partial<Omit<MyRouteObject, 'children'>>

export interface CachedRoute {
  path: string
  componentName: string
}
