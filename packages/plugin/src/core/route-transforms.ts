/**
 * 路由转换函数
 * @description 对已构建的路由树进行后处理转换：
 *              - replacePaths: 支持 [currentPath] 占位符的路径替换
 *              - cleanIsRoot: 清除 isRoot 标记
 *              - removeEmptyChildren: 移除空 children 并处理 index 路由
 */

import type { FrameworkConfig } from './contracts'
import type { RouteObject } from './routes-builder'

// ============================================================================
// 路径替换（支持 [currentPath] 占位符）
// ============================================================================

export const replacePaths = (routes: RouteObject[]): RouteObject[] => {
  return routes.map(route => {
    if (!('replacePath' in route) && !route.children?.length) {
      return route
    }

    const { replacePath, children, ...rest } = route
    const newRoute = { ...rest }

    if (replacePath) {
      if (replacePath.includes('[currentPath]')) {
        // path 可能缺失（index 路由）；`?? ''` 避免 String.replace 把 undefined 当字面量插入
        const currentPath = newRoute.path ?? ''
        let newPath = replacePath.replace('[currentPath]', currentPath)
        newPath = newPath.replace(/\/+/g, '/')
        newRoute.path = newPath
      } else {
        newRoute.path = replacePath
      }
    }

    if (children?.length) {
      newRoute.children = replacePaths(children)
    }

    return newRoute
  })
}

// ============================================================================
// 清除 isRoot 属性
// ============================================================================

/**
 * 递归剥掉路由节点上的指定字段
 * @description `cleanIsRoot` 与 `stripInternalFields` 是同一套遍历（剥字段集 → 递归 children
 *              → 空 children 早退）的两个实例，只差字段清单；收敛在此，避免两处各自漂移。
 *              纯函数：返回新树，不改动入参。
 */
const stripRouteFields = (
  route: RouteObject,
  fields: readonly string[]
): RouteObject => {
  const rest = { ...route }
  for (const field of fields) delete rest[field]

  const { children } = rest
  if (!children?.length) return rest

  return {
    ...rest,
    children: children.map(child => stripRouteFields(child, fields))
  }
}

const IS_ROOT_FIELDS = ['isRoot', 'type'] as const

export const cleanIsRoot = (route: RouteObject): RouteObject =>
  stripRouteFields(route, IS_ROOT_FIELDS)

// ============================================================================
// 移除空 children 并处理 index 路由
// ============================================================================

export const removeEmptyChildren = (
  route: RouteObject,
  config: FrameworkConfig
): RouteObject => {
  const { children } = route

  if (!children?.length) {
    const { children: _children, ...rest } = route
    return rest as RouteObject
  }

  const processedChildren = children.map((child: RouteObject) =>
    removeEmptyChildren(child, config)
  )

  if (route.type === 'wrap' || route.isLayout) {
    return { ...route, children: processedChildren }
  }

  const componentKey = config.componentKey
  const component = route[componentKey]

  if (!component) {
    const { [componentKey]: _comp, ...rest } = route
    return { ...rest, children: processedChildren } as RouteObject
  }

  const {
    path,
    [componentKey]: comp,
    type: _type,
    children: _children,
    ...rest
  } = route
  const indexKey = config.indexKey as string
  const indexValue = config.indexValue as string | boolean

  return {
    path,
    children: [
      { [indexKey]: indexValue, [componentKey]: comp, ...rest } as RouteObject,
      ...processedChildren
    ]
  }
}

// ============================================================================
// 剥离内部元数据（分组链 / 布局链 / 布局标记）
// ============================================================================

/**
 * 递归移除路由树上的 `groupChain` / `layoutChain` / `isLayout` 字段
 * @description 这三个都是**内部载体**：分组归属、逐层布局、布局容器标记在建树与预览
 *              阶段需要它们，但它们都不属于 React Router / vue-router 的路由契约。
 *              生成代码时会用 `stringifyWithCode` 把整棵路由树序列化成对象字面量，任何
 *              残留字段都会原样写进 `RouteObject[]` / `RouteRecordRaw[]` 的成员里 ——
 *              命中 TS 的多余属性检查（且运行时多出未知属性）。因此必须在**下发到模板
 *              之前**剥掉。纯函数：返回新树，不改动入参。
 */
const INTERNAL_FIELDS = [
  'groupChain',
  'layoutChain',
  'layoutFiles',
  'isLayout'
] as const

export const stripInternalFields = (
  routes: RouteObject[],
  extraFields: readonly string[] = []
): RouteObject[] => {
  const fields =
    extraFields.length > 0
      ? [...INTERNAL_FIELDS, ...extraFields]
      : INTERNAL_FIELDS
  return routes.map(route => stripRouteFields(route, fields))
}
