import {
  Suspense,
  lazy,
  type ComponentType,
  type JSX,
  type LazyExoticComponent
} from 'react'
import {
  RouterProvider,
  type ActionFunction,
  type LoaderFunction,
  type RouteObject
} from 'react-router'
import { createBrowserRouter } from 'react-router-dom'
import type { MyRouteObject, PageConfigObject, PageStringType } from './types'
import utils from './utils'

const createPageString = (pagesString: PageStringType) => {
  const result: PageStringType = {}

  for (const [key, value] of Object.entries(pagesString)) {
    const newKey = key.includes('index.tsx')
      ? key.replace('index.tsx', 'index.ts')
      : key
    result[newKey] = value
  }

  return result
}

const routerLazyLoadingFn = (
  Element: LazyExoticComponent<ComponentType<unknown>>,
  LoadingElement?: (() => JSX.Element) | true
) => (
  <Suspense
    fallback={
      !LoadingElement ? (
        <></>
      ) : typeof LoadingElement === 'boolean' ? (
        <>loading...</>
      ) : (
        <LoadingElement />
      )
    }
  >
    <Element />
  </Suspense>
)

const formatPageModule = (
  pagesString: PageStringType,
  pagesModule: Record<string, PageConfigObject>
): [string, PageConfigObject][] => {
  return Object.keys(pagesString).map(page => {
    const newPage = page.replace('index.ts', 'page.ts')
    return pagesModule[newPage]
      ? [newPage, pagesModule[newPage]]
      : [newPage, {}]
  })
}

const createBaseRoutes = () => {
  const pagesString = createPageString({
    ...import.meta.glob('/src/pages/**/index.ts'),
    ...import.meta.glob('/src/pages/**/index.tsx'),
    ...import.meta.glob('/src/pages/*.tsx')
  } as PageStringType)

  const pagesModule: Record<string, PageConfigObject> = {
    ...import.meta.glob('/src/pages/**/page.ts', {
      eager: true, // 改成 具体模块导出的值,在 default 下面
      import: 'default' // 配置默认就导出模块中的 default 属性
    })
  }

  return formatPageModule(pagesString, pagesModule).map(([pagePath, page]) => {
    const path: string = utils.replaceBracketsWithColon(
      page?.path ||
        pagePath.replace('/src/pages', '').replace('/page.ts', '') ||
        '/'
    )

    const compPath = pagePath.replace('page.ts', 'index.ts')

    // 构建组件加载函数
    const Component = page?.loading
      ? () => routerLazyLoadingFn(lazy(pagesString[compPath]), page?.loading)
      : page?.Component ||
        (() => routerLazyLoadingFn(lazy(pagesString[compPath])))

    return {
      path:
        path === '/home' || path === '/root'
          ? '/'
          : path.toLocaleLowerCase() === '/notfound' || path === '/404'
            ? '/*'
            : path,
      type: page?.type, // 添加type属性
      loader: page?.loader as LoaderFunction<unknown>,
      action: page?.action as ActionFunction<unknown>,
      isRoot: path === '/root',
      Component
    }
  })
}

const buildRouteTree = (routes: MyRouteObject[]) => {
  const routeMap: Record<string, MyRouteObject & { isRoot?: boolean }> = {}

  // 按路径长度排序路由
  const sortedRoutes = [...routes].sort((a, b) => a.path.length - b.path.length)

  // 初始化路由映射
  for (const route of sortedRoutes) {
    routeMap[route.path] = { ...route, children: [] }
  }

  const rootRoutes: MyRouteObject[] = []

  for (const route of sortedRoutes) {
    const path = route.path

    // 处理根路径或一级路径
    if (path === '/' || !path.includes('/')) {
      const { isRoot, ...rest } = routeMap[path]
      rootRoutes.push(rest)
      continue
    }

    const pathParts = path.split('/').filter(Boolean)
    if (pathParts.length <= 1) {
      const { isRoot, ...rest } = routeMap[path]
      rootRoutes.push(rest)
      continue
    }

    // 构建父路径并查找父路由
    const parentPath = `/${pathParts.slice(0, -1).join('/')}`
    const parentRoute = routeMap[parentPath]

    if (parentRoute) {
      // 创建子路由
      const relativePath = pathParts[pathParts.length - 1]
      const childRoute = {
        ...routeMap[path],
        path: relativePath
      }
      parentRoute.children?.push(childRoute)
    } else {
      rootRoutes.push(routeMap[path])
    }
  }

  return rootRoutes
}

const removeEmptyChildren = (route: MyRouteObject): MyRouteObject => {
  // 如果路由没有子路由，直接移除 children 属性
  if (!route.children?.length) {
    const { children, ...rest } = route
    return rest
  }

  // 检查是否存在 index 路由
  const hasIndexRoute = route.children.some(
    child => child.path === '' || child.path === '/'
  )

  // 根据type属性处理路由格式，如果type为空则按single处理
  const routeType = route.type || 'single'

  if (routeType === 'single') {
    // type为single时，将当前路由组件转换为index子路由
    const { path, children, Component, type, ...rest } = route
    return {
      path,
      children: [
        { index: true, Component, ...rest } as MyRouteObject,
        ...children.map(removeEmptyChildren)
      ]
    }
  } else if (routeType === 'wrap') {
    // type为wrap时，保持当前路由组件，并将子路由作为常规子路由
    return {
      ...route,
      children: route.children.map(removeEmptyChildren)
    }
  }

  // 默认行为（向后兼容）
  // 如果没有 index 路由但当前路由有 Component，则创建一个新的 index 路由
  if (!hasIndexRoute && route.Component) {
    const { path, children, Component, ...rest } = route
    return {
      path,
      children: [
        { index: true, Component, ...rest } as MyRouteObject,
        ...children.map(removeEmptyChildren)
      ]
    }
  }

  // 如果有 index 路由，则将父路由属性合并到 index 子路由中
  if (hasIndexRoute) {
    const { path, children, ...rest } = route
    const updatedChildren = children.map(child => {
      if (child.path === '' || child.path === '/') {
        // 将父路由属性合并到 index 子路由中，子路由属性优先
        return {
          ...rest,
          ...child
        }
      }
      return child
    })

    return {
      path,
      children: updatedChildren.map(removeEmptyChildren)
    }
  }

  // 其他情况，递归处理子路由
  return {
    ...route,
    children: route.children.map(removeEmptyChildren)
  }
}

// 添加一个新的函数用于清理路由对象，移除 isRoot 属性
const cleanRoute = (
  route: MyRouteObject & { isRoot?: boolean }
): MyRouteObject => {
  const { isRoot, type, ...cleanedRoute } = route
  return {
    ...cleanedRoute,
    children: cleanedRoute.children?.map(cleanRoute)
  }
}

const processRoutes = (routes: MyRouteObject[]) => {
  return buildRouteTree(routes).map(removeEmptyChildren).map(cleanRoute)
}

const handleRootRoute = (routes: (MyRouteObject & { isRoot?: boolean })[]) => {
  const rootRoutes = routes.filter(r => r.isRoot)
  if (rootRoutes.length > 1)
    throw new Error('There cannot be multiple root routes in a route')

  const [rootRoute] = rootRoutes
  const homeRoute = routes.find(r => r.path === '/')
  const notFoundRoute = routes.find(r => r.path === '/*')

  const filteredRoutes = routes.filter(
    r => r !== rootRoute && r !== homeRoute && r !== notFoundRoute
  )

  if (utils.hasDuplicateProperty(filteredRoutes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  const processedRoutes = [
    rootRoute && {
      ...rootRoute,
      children: [
        homeRoute && { ...homeRoute, index: true },
        ...processRoutes(filteredRoutes)
      ].filter((route): route is NonNullable<typeof route> => Boolean(route))
    },
    notFoundRoute
  ].filter((route): route is NonNullable<typeof route> => Boolean(route))

  return processedRoutes.map(cleanRoute)
}

const formatRoutes = (routes: (MyRouteObject & { isRoot?: boolean })[]) => {
  if (routes.some(r => r.isRoot)) return handleRootRoute(routes)

  if (utils.hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return processRoutes(routes)
}

export const routes = formatRoutes(createBaseRoutes()) as RouteObject[]

export const RouterAutoProvider = () => (
  <RouterProvider router={createBrowserRouter(routes)} />
)
