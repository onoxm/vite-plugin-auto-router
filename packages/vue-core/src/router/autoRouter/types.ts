import type { RouteRecordRaw } from 'vue-router'

export type PagesComponentType = Record<string, () => Promise<unknown>>

export interface MyRouteObject extends Omit<RouteRecordRaw, 'children'> {
  type?: 'single' | 'wrap'
  replacePath?: string
  children?: MyRouteObject[]
}

export type PageConfig = Partial<
  Omit<MyRouteObject, 'component' | 'children' | 'replacePath'>
>
