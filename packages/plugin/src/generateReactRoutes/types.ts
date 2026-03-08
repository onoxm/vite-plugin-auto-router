import type { JSX } from 'react'
import type { RouteObject } from 'react-router'

export interface MyRouteObject extends Omit<RouteObject, 'path' | 'children'> {
  path: string
  type?: 'single' | 'wrap'
  children?: MyRouteObject[]
}

export interface PageConfig extends Partial<Omit<MyRouteObject, 'children'>> {
  loading?: (() => JSX.Element) | true
}

export interface CachedRoute {
  path: string
  componentName: string
}
