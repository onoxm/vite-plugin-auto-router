export const removeEmptyChildrenTemplate = (useTs: boolean) => {
  return `
const removeEmptyChildren = ${useTs ? '(route: MyRouteObject): MyRouteObject' : '(route)'} => {
  const { children } = route

  if (!children?.length) {
    const { children: _, ...rest } = route
    return rest
  }

  const processedChildren = children.map(removeEmptyChildren)

  if (route.type === 'wrap') {
    return { ...route, children: processedChildren }
  }

  const { path, element, type, children: _, ...rest } = route

  if (!element) {
    return { path, ...rest, children: processedChildren }
  }

  return {
    path,
    children: [
      { index: true, element, ...rest }${useTs ? ' as MyRouteObject' : ''},
      ...processedChildren
    ]
  }
}`
}
