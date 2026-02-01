export type PageStringType = Record<string, () => Promise<unknown>>

export interface MyRouteObject {
  path: string
  index?: boolean
  type?: 'single' | 'wrap'
  component?: any
  children?: MyRouteObject[]
}

export type PageConfig = Partial<Omit<MyRouteObject, 'children'>>
