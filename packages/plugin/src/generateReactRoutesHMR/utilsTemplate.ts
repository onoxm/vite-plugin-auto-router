export const utilsTemplate = (useTs: boolean) => {
  return `
const hasDuplicateProperty = ${useTs ? '<T, K extends keyof T>(items: T[], propName: K)' : '(items, propName)'} => {
  const seenValues = new Set()
  return items.some(item => {
    if (seenValues.has(item[propName])) {
      return true
    }
    seenValues.add(item[propName])
    return false
  })
}

const replaceBracketsWithColon = ${useTs ? '(str: string)' : '(str)'} => {
  return str.replace(/\\[([^\\]]+)\\]/g, ':$1').replace('.tsx', '')
}

export const replacePaths = ${useTs ? '(routes: MyRouteObject[]): RouteObject[]' : '(routes)'} => {
  return routes.map(route => {
    if (!('replacePath' in route) && !route.children?.length) {
      return route${useTs ? ' as RouteObject' : ''}
    }

    const { replacePath, children, ...rest } = route
    const newRoute = { ...rest }

    if (replacePath) {
      if (replacePath.includes('[currentPath]')) {
        const currentPath = newRoute.path
        newRoute.path = replacePath.replace('[currentPath]', currentPath)
      } else {
        newRoute.path = replacePath
      }
    }

    if (children?.length) {
      ${useTs ? ';(newRoute as MyRouteObject)' : 'newRoute'}.children = replacePaths(
        children
      )${useTs ? ' as RouteObject[]' : ''}
    }

    return newRoute${useTs ? ' as RouteObject' : ''}
  })
}`
}
