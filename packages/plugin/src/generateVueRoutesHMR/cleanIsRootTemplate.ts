export const cleanIsRootTemplate = (useTs: boolean) => {
  return `
const cleanIsRoot = ${
    useTs
      ? `(
  route: MyRouteObject & { isRoot?: boolean }
): MyRouteObject`
      : '(route)'
  } => {
  const { isRoot, type, children, ...rest } = route
  const result${useTs ? ': MyRouteObject' : ''} = { ...rest }

  if (children?.length) {
    result.children = children.map(cleanIsRoot)
  }

  return result
}
`
}
