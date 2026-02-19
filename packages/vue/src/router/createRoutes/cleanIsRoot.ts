import type { MyRouteObject } from './types'

export const cleanIsRoot = (
  route: MyRouteObject & { isRoot?: boolean }
): MyRouteObject => {
  const { isRoot, ...rest } = route
  const result = { ...rest } as MyRouteObject

  if (result.children?.length) {
    result.children = result.children.map(cleanIsRoot)
  }

  return result
}
