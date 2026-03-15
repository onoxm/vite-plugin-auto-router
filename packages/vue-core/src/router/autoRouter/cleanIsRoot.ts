import type { MyRouteObject } from './types'

export const cleanIsRoot = (
  route: MyRouteObject & { isRoot?: boolean }
): MyRouteObject => {
  const { isRoot, type, children, ...rest } = route
  const result: MyRouteObject = { ...rest }

  if (children?.length) {
    result.children = children.map(cleanIsRoot)
  }

  return result
}
