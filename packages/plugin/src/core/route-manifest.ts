/**
 * 路由元信息（preset 契约的数据面）
 * @description 从生成管道的**末端结果**（已剥 `(group)` 段、已应用 `path` 改名、
 *              已建树）收集出扁平路由列表，并派生类型安全导航所需的 `RouteMeta`。
 *
 *              为什么不重新解析目录：`replacePath`、`asIndex`、分组布局归拢都会改变
 *              最终形态，只有末端树才是与运行时路由同源的事实。0.13.x 的浏览器快照
 *              也复用同一份数据，避免两套遍历各自漂移。
 */

import type { GeneratorConfig } from './framework-adapters'
import type { RouteObject } from './routes-builder'
import type { CachedRoute } from './contracts'

/**
 * 单条路由的公开元信息
 * @description `path` 使用对外语法 `[id]`，而不是运行时路由对象里的 `:id` ——
 *              目录命名、README 与该字段保持一致；需要 `:id` 的消费方（如 Vue 的
 *              `RouteNamedMap`）自行转换。
 */
export interface RouteRecord {
  /**
   * 最终路径模式
   * @description 动态段统一写 `[id]`；index 路由追加到父路由后取父路径。
   */
  path: string
  /**
   * 路由名
   * @description 默认等于 `path`；页面配置显式写 `name` 时覆盖。
   *              解析后的全集（派生 ∪ 显式）出现重复会在生成期报错。
   */
  name: string
  /**
   * 动态参数名，按在路径中出现的顺序排列
   * @example `/order/[id]/post/[pid]` → `['id', 'pid']`
   */
  params: string[]
  /** 是否为 index 路由 */
  index?: true
  /** 是否为 404 / notfound 通配路由 */
  notFound?: true
  /** 组件名（由组件文件路径生成） */
  component?: string
  /** 组件源文件路径，相对 `projectRoot` */
  componentPath?: string
  /** 分组链，`(a)/(b)` → `['a', 'b']` */
  groups?: string[]
  /** 覆盖该路由的布局文件路径（相对 `projectRoot`），由外到内 */
  layouts?: string[]
  /** 父路由的 `path`；顶层路由不写 */
  parentPath?: string
  /**
   * 页面配置（剔除插件与框架保留字段后的用户字段）
   * @description 例如 `meta` / `handle`。值保持原样，不对其做序列化加工。
   */
  config: Record<string, unknown>
}

/**
 * 类型安全导航使用的元信息
 * @description 由 `RouteRecord[]` 纯派生，增强包不需要再遍历一次。
 *              404 通配不计入 `paths` / `patterns` / `names`。
 */
export interface RouteMeta {
  /** 可导航路径模式列表，按首次出现顺序去重 */
  paths: string[]
  /** 路径模式 → 参数映射，如 `{ '/order/[id]': { id: 'string' } }` */
  patterns: Record<string, Record<string, string>>
  /** 路由名 → 路径模式 */
  names: Record<string, string>
}

/** 一轮生成产出的完整元信息 */
export interface RouteManifest {
  routes: RouteRecord[]
  meta: RouteMeta
}

export interface BuildRouteManifestInput {
  /** 生成管道末端的路由树（`GenerateRoutesOutput.routes`） */
  routes: RouteObject[]
  /** 本轮使用的框架 adapter 配置 */
  config: GeneratorConfig
  /** 组件占位 key → 组件信息，用于补出 `componentPath` */
  cachedRoutes?: Map<string, CachedRoute>
}

/**
 * 路径里的动态段：`:id` → `[id]`
 * @description 只匹配标识符形式的参数名。Vue 的 404 通配
 *              `/:pathMatch(.*)*` 不在此转换范围内（404 保持原样，且不进入 meta）。
 */
const toPublicPath = (path: string): string =>
  path.replace(/:([A-Za-z0-9_]+)/g, '[$1]')

/** 从对外路径里提取动态参数名 */
const extractParams = (path: string): string[] => {
  const params: string[] = []
  for (const match of path.matchAll(/\[([^\[\]/]+)\]/g)) {
    params.push(match[1])
  }
  return params
}

/**
 * 把「相对当前容器」的路由 path 拼成绝对路径
 * @description 建树后子路由的 `path` 只剩末段（如 `/user/profile` 的子节点是
 *              `profile`），不占段容器（无 path 或 `path: ''`）则沿用父路径。
 */
const resolvePath = (basePath: string, rawPath: string): string => {
  if (rawPath === '') return basePath
  if (rawPath.startsWith('/')) return rawPath
  return `${basePath === '/' ? '' : basePath}/${rawPath}`
}

/** 不属于页面配置的内部字段 */
const RESERVED_FIELDS = new Set([
  'path',
  'children',
  'type',
  'replacePath',
  'groupChain',
  'layoutChain',
  'layoutFiles',
  'isLayout',
  'isRoot',
  'asIndex',
  'name'
])

/** 提取用户配置：剔除内部字段与框架保留 key */
const extractConfig = (
  node: RouteObject,
  config: GeneratorConfig
): Record<string, unknown> => {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) {
    if (RESERVED_FIELDS.has(key)) continue
    if (key === config.componentKey || key === config.indexKey) continue
    result[key] = value
  }
  return result
}

interface WalkState {
  /** 当前容器的绝对路径 */
  basePath: string
  /** 最近一层可导航父路由的绝对路径；顶层为 undefined */
  parentPath?: string
  /** 祖先容器累计的布局文件 */
  layouts: string[]
  /** 祖先容器累计的分组链 */
  groups: string[]
}

/**
 * 构建扁平路由元信息
 * @description 一次前序遍历，产出与路由树顺序一致的 `RouteRecord[]` 和派生 meta。
 *              布局容器与「已拆出 index 子路由的结构节点」不产出记录：它们不是可
 *              导航页面，保留只会让 preset 拿到重复的 path / name。
 */
export const buildRouteManifest = ({
  routes,
  config,
  cachedRoutes
}: BuildRouteManifestInput): RouteManifest => {
  const records: RouteRecord[] = []
  const componentKey = config.componentKey
  const indexKey = config.indexKey as string
  const indexValue = config.indexValue

  const walk = (nodes: RouteObject[], state: WalkState): void => {
    for (const node of nodes) {
      const rawPath = typeof node.path === 'string' ? node.path : ''
      const isIndex = node[indexKey] === indexValue || rawPath === ''
      const resolvedPath = isIndex
        ? state.basePath
        : resolvePath(state.basePath, rawPath)

      const layouts = Array.isArray(node.layoutFiles)
        ? node.layoutFiles
        : state.layouts
      const groups = node.groupChain?.length
        ? [...state.groups, ...node.groupChain]
        : state.groups

      const component =
        typeof node[componentKey] === 'string'
          ? (node[componentKey] as string)
          : undefined
      // 结构节点：布局容器（isLayout）与已把页面下推到 index 子路由的父节点。
      // 后者由 `processSingleRoute` 保证不再持有组件，这里再用「存在 index 子路由」
      // 兜住 `__root__` 这类由布局逻辑生成的根容器。
      const hasIndexChild = Boolean(
        node.children?.some(child => child[indexKey] === indexValue)
      )
      const isStructural = node.isLayout === true || hasIndexChild

      if (component && !isStructural) {
        const notFound = resolvedPath === config.notFoundPath
        // 404 的 path 是框架原生通配语法，不做 `:id` → `[id]` 转换
        const publicPath = notFound ? resolvedPath : toPublicPath(resolvedPath)
        const componentPath = cachedRoutes?.get(component)?.path
        const explicitName = node.name
        if (
          explicitName !== undefined &&
          (typeof explicitName !== 'string' || explicitName.length === 0)
        ) {
          throw new Error(
            `Invalid route name on "${publicPath}": expected a non-empty string, got ${JSON.stringify(
              explicitName
            )}.`
          )
        }
        const name =
          typeof explicitName === 'string' ? explicitName : publicPath

        records.push({
          path: publicPath,
          name,
          params: notFound ? [] : extractParams(publicPath),
          ...(isIndex ? { index: true as const } : {}),
          ...(notFound ? { notFound: true as const } : {}),
          component,
          ...(componentPath ? { componentPath } : {}),
          ...(groups.length ? { groups } : {}),
          ...(layouts.length ? { layouts } : {}),
          ...(state.parentPath !== undefined
            ? { parentPath: state.parentPath }
            : {}),
          config: extractConfig(node, config)
        })
      }

      if (node.children?.length) {
        walk(node.children, {
          basePath: resolvedPath,
          parentPath: resolvedPath,
          layouts,
          groups
        })
      }
    }
  }

  walk(routes, { basePath: '/', layouts: [], groups: [] })

  assertUniqueNames(records)
  return { routes: records, meta: buildRouteMeta(records) }
}

/** 从扁平记录派生类型安全导航所需的数据 */
const buildRouteMeta = (records: RouteRecord[]): RouteMeta => {
  const meta: RouteMeta = { paths: [], patterns: {}, names: {} }

  for (const record of records) {
    if (record.notFound) continue

    if (!(record.path in meta.patterns)) meta.paths.push(record.path)
    meta.patterns[record.path] = Object.fromEntries(
      record.params.map(param => [param, 'string'])
    )
    meta.names[record.name] = record.path
  }

  return meta
}

/**
 * 断言路由名唯一
 * @description 派生名（默认取 path）与显式 `name` 一视同仁：两套命名混用时，
 *              只查显式字段会漏掉「显式名撞上别人的派生名」的情况。
 */
const assertUniqueNames = (records: RouteRecord[]): void => {
  const owners = new Map<string, RouteRecord>()

  for (const record of records) {
    const existing = owners.get(record.name)
    if (existing) {
      const source = (item: RouteRecord): string =>
        item.componentPath ?? '<unknown>'
      throw new Error(
        `Duplicate route name "${record.name}": "${existing.path}" (${source(
          existing
        )}) and "${record.path}" (${source(
          record
        )}). Route names must be unique.`
      )
    }
    owners.set(record.name, record)
  }
}
