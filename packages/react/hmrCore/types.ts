import type { ComponentType, JSX } from 'react'
import type { RouteObject } from 'react-router'

export type PageComponent = Record<string, ComponentType<unknown>>

export type PageComponentLazy = Record<
  string,
  () => Promise<{ default: ComponentType<unknown> }>
>

export interface MyRouteObject extends Omit<RouteObject, 'path' | 'children'> {
  path: string
  type?: 'single' | 'wrap'
  children?: MyRouteObject[]
}

export interface PageConfig extends Partial<Omit<MyRouteObject, 'children'>> {
  loading?: JSX.Element | true
}
