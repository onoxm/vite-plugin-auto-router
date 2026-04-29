import type { RouteRecordRaw } from 'vue-router'

export interface MyRouteObject extends Omit<
  RouteRecordRaw,
  'path' | 'children' | 'component'
> {
  path: string
  component?: string
  replacePath?: string
  type?: 'single' | 'wrap'
  children?: MyRouteObject[]
}

export type PageConfig = Partial<Omit<MyRouteObject, 'children'>>

export interface CachedRoute {
  path: string
  componentName: string
}
