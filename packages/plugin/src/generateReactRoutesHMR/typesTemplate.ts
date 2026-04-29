export const typesTemplate = (
  useTs: boolean,
  lazy: boolean,
  keepRoot: boolean
) => {
  return useTs
    ? `
${
  lazy
    ? `import {
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent
} from 'react'`
    : "import type { ComponentType } from 'react'"
}
import type { RouteObject } from 'react-router'

${
  lazy
    ? `type PagesComponentType = Record<
  string,
  () => Promise<{ default: ComponentType<unknown> }>
>`
    : 'type PagesComponentType = Record<string, ComponentType<unknown>>'
}

interface MyRouteObject extends Omit<RouteObject, 'path' | 'children'> {
  path: string
  type?: 'single' | 'wrap'
  replacePath?: string
  children?: MyRouteObject[]
}

${
  keepRoot
    ? ''
    : `type RouteWithIsRoot = MyRouteObject & { isRoot?: boolean }

`
}export type PageConfig = Partial<
  Omit<MyRouteObject, 'Component' | 'element' | 'children' | 'replacePath'>
>`
    : lazy
      ? `
import { lazy, Suspense } from 'react'
`
      : ''
}
