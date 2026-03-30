import type { ComponentType } from 'react'
import type { RouteObject } from 'react-router-dom'

export type PagesComponentType = Record<string, ComponentType<unknown>>

export type PageComponentLazy = Record<
  string,
  () => Promise<{ default: ComponentType<unknown> }>
>

export interface MyRouteObject extends Omit<RouteObject, 'path' | 'children'> {
  path: string
  type?: 'single' | 'wrap'
  children?: MyRouteObject[]
}

export type PageConfig = Partial<
  Omit<MyRouteObject, 'Component' | 'element' | 'children' | 'path'>
>
