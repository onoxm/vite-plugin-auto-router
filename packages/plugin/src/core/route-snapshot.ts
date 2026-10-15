/**
 * 路由树序列化（唯一实现点）
 * @description 把最终的 `RouteObject[]` 序列化成一份结构化快照 `RouteSnapshot`，
 *              供终端 `log: 'tree' | 'json'` 渲染，以及将来的浏览器端点
 *              （0.13.x `/_onoxm/routes`）复用 —— 两者吃同一份结果，不再各写一份。
 *
 *              之所以单独成模块：`preview.ts` 与 devServer 侧的 transform 曾各自
 *              实现 `isIndexRoute` / `resolveComponentName` / `countRoutes` 与一份
 *              路由树遍历。0.11.x 正在改路径解析（分组段剥离、布局节点合成、`path`
 *              改名），两份实现必然漂移，故在此归一。
 *
 *              本模块纯函数：只读输入，不写盘，无 fs/path 依赖。类型留在 `core/`
 *              内部，不进公开 exports。
 */

import type { GeneratorConfig } from './framework-adapters'
import type { RouteObject } from './routes-builder'
import type { CachedRoute, ConfigImport } from './scanner'

export interface SnapshotContext {
  cachedRoutes: Map<string, CachedRoute>
  cachedConfigImports: Map<string, ConfigImport>
  routesPath: string
}

/**
 * 单节点序列化结果
 * @description 同时承载两类信息：JSON 契约字段（`path` / `index` / `component` /
 *              `group` / `layout` / `children`）与 tree 渲染所需的展示字段（`isRoot`）。
 *              `formatRoutesJson` 只投影前者，故 `log: 'json'` 输出逐字节不变。
 */
export interface RouteSnapshotNode {
  /** 原始 `path`；React 的 index 路由没有 path，兜底为空串 */
  path: string
  index?: boolean
  component?: string
  /** 分组链（`(a)/(b)` → `['a','b']`）；无分组时不写出 */
  group?: string[]
  /** 布局容器标记（`__layout__` 织出的目录节点）；非布局节点不写出 */
  layout?: boolean
  /**
   * 根容器标记
   * @description **不属于** JSON 契约（`toRoutesJson` 投影时剔除），仅供 tree 渲染
   *              判定「无组件的根节点显示为 RootLayout」。始终计算：它只是搬运
   *              `RouteObject.isRoot`，无额外开销。
   */
  isRoot?: boolean
  children?: RouteSnapshotNode[]
}

/**
 * 路由快照
 * @description `log: 'json'` 的载荷基本是它的子集（去掉展示字段后即 `RoutesJsonOutput`）。
 *              将来 0.13.x 浏览器端点的 `ExplorerData` 是它的超集，届时在此扩展字段，
 *              消费方（tree / json / 端点）自然同步。
 */
export interface RouteSnapshot {
  framework: 'react' | 'vue'
  routesFile: string
  routeCount: number
  componentCount: number
  routes: RouteSnapshotNode[]
  components: { name: string; path: string }[]
  configImports: { name: string; source: string; kind: string }[]
}

/** `log: 'json'` 的节点契约（快照节点去掉展示字段后的子集） */
export interface RoutesJsonRoute {
  path: string
  index?: boolean
  component?: string
  group?: string[]
  layout?: boolean
  children?: RoutesJsonRoute[]
}

/** `log: 'json'` 的输出契约 */
export interface RoutesJsonOutput {
  framework: 'react' | 'vue'
  routesFile: string
  routeCount: number
  componentCount: number
  routes: RoutesJsonRoute[]
  components: { name: string; path: string }[]
  configImports: { name: string; source: string; kind: string }[]
}

/** 递归统计路由节点总数（含后代） */
function countRoutes(routes: RouteObject[]): number {
  let count = 0
  for (const route of routes) {
    count++
    if (route.children) {
      count += countRoutes(route.children)
    }
  }
  return count
}

/**
 * 判定一条路由是否渲染为 index
 * @description React 读 `index === true`（adapter 的 indexKey 为 'index'）；
 *              Vue 的 index 路由是子层里 `path === ''` 的那条。
 */
function isIndexRoute(
  route: RouteObject,
  config: GeneratorConfig,
  isChild: boolean
): boolean {
  if (config.indexKey === 'index') {
    return route.index === true
  }
  return isChild && route.path === ''
}

/** 由组件占位 key 反查组件名；key 非字符串（如 CodeFragment）或未登记时返回 undefined */
function resolveComponentName(
  route: RouteObject,
  config: GeneratorConfig,
  ctx: SnapshotContext
): string | undefined {
  const key = route[config.componentKey] as unknown
  if (typeof key !== 'string') return undefined
  return ctx.cachedRoutes.get(key)?.componentName
}

function buildNode(
  route: RouteObject,
  config: GeneratorConfig,
  ctx: SnapshotContext,
  isChild: boolean
): RouteSnapshotNode {
  const node: RouteSnapshotNode = {
    path: route.path ?? ''
  }

  if (isIndexRoute(route, config, isChild)) {
    node.index = true
  }

  if (route.groupChain?.length) {
    node.group = route.groupChain
  }

  if (route.isLayout) {
    node.layout = true
  }

  if (route.isRoot) {
    node.isRoot = true
  }

  const componentName = resolveComponentName(route, config, ctx)
  if (componentName) {
    node.component = componentName
  }

  const children = route.children ?? []
  if (children.length > 0) {
    node.children = children.map(child => buildNode(child, config, ctx, true))
  }

  return node
}

/**
 * 构建路由快照
 * @description tree 渲染与 json 输出共用本函数，保证两者「同一份结果」。
 */
export function buildRouteSnapshot(
  routes: RouteObject[],
  config: GeneratorConfig,
  ctx: SnapshotContext
): RouteSnapshot {
  return {
    framework: config.framework,
    routesFile: ctx.routesPath,
    routeCount: countRoutes(routes),
    componentCount: ctx.cachedRoutes.size,
    routes: routes.map(route => buildNode(route, config, ctx, false)),
    components: Array.from(ctx.cachedRoutes.values()).map(c => ({
      name: c.componentName,
      path: c.path
    })),
    configImports: Array.from(ctx.cachedConfigImports.values()).map(imp => ({
      name: imp.name,
      source: imp.source,
      kind: imp.kind
    }))
  }
}

function toJsonNode(node: RouteSnapshotNode): RoutesJsonRoute {
  const entry: RoutesJsonRoute = {
    path: node.path
  }

  if (node.index) {
    entry.index = true
  }

  if (node.group?.length) {
    entry.group = node.group
  }

  if (node.layout) {
    entry.layout = true
  }

  if (node.component) {
    entry.component = node.component
  }

  if (node.children?.length) {
    entry.children = node.children.map(toJsonNode)
  }

  return entry
}

/**
 * 把快照投影成 `log: 'json'` 的输出契约
 * @description 剔除展示字段（`isRoot`），字段书写顺序与历史一致，保证既有断言与
 *              CI 消费方看到的输出逐字节不变。
 */
export function toRoutesJson(snapshot: RouteSnapshot): RoutesJsonOutput {
  return {
    framework: snapshot.framework,
    routesFile: snapshot.routesFile,
    routeCount: snapshot.routeCount,
    componentCount: snapshot.componentCount,
    routes: snapshot.routes.map(toJsonNode),
    components: snapshot.components,
    configImports: snapshot.configImports
  }
}
