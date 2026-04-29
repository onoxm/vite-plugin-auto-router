export const typesTemplate = () => {
  return `
import type { RouteRecordRaw } from 'vue-router'

type PagesComponentType = Record<string, () => Promise<unknown>>

interface MyRouteObject extends Omit<RouteRecordRaw, 'children'> {
  type?: 'single' | 'wrap'
  replacePath?: string
  children?: MyRouteObject[]
}

export type PageConfig = Partial<
  Omit<MyRouteObject, 'component' | 'children' | 'replacePath'>
>
`
}
