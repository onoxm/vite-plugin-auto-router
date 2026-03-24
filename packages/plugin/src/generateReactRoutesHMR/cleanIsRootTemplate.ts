export const cleanIsRootTemplate = (useTs: boolean) => {
  return `
const cleanIsRoot = ${useTs ? '(route: RouteWithIsRoot): MyRouteObject' : '(route)'} => {
  const { isRoot, type, children, ...rest } = route${
    useTs
      ? ` as RouteWithIsRoot & {
    type?: unknown
  }`
      : ''
  }

  if (!children?.length) {
    return rest
  }

  return {
    ...rest,
    children: children.map(cleanIsRoot)
  }
}`
}
