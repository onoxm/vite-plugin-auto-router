/**
 * log:'tree' | 'json' 路由预览
 * @description 将 RouteObject[] 渲染为可读的树形摘要字符串（'tree'）
 *              或机器可读的 JSON（'json'），供 log 参数在控制台输出。
 *              与是否写盘无关，仅由 log 参数控制是否打印。
 *              纯函数实现：所有数据通过参数传入，无 fs/path 依赖。
 */

import { log } from '../utils'
import type { GeneratorConfig } from './framework-adapters'
import type { RouteObject } from './routes-builder'
import type { CachedRoute, ConfigImport } from './scanner'

export interface PreviewContext {
  cachedRoutes: Map<string, CachedRoute>
  cachedConfigImports: Map<string, ConfigImport>
  routesPath: string
}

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

function resolveComponentName(
  route: RouteObject,
  config: GeneratorConfig,
  ctx: PreviewContext
): string | undefined {
  const key = route[config.componentKey] as unknown
  if (typeof key !== 'string') return undefined
  return ctx.cachedRoutes.get(key)?.componentName
}

function formatRoutePath(
  route: RouteObject,
  config: GeneratorConfig,
  isChild: boolean
): string {
  if (isIndexRoute(route, config, isChild)) {
    return '(index)'
  }
  return route.path || '/'
}

function renderRoute(
  route: RouteObject,
  config: GeneratorConfig,
  ctx: PreviewContext,
  prefix: string,
  isLast: boolean,
  isChild: boolean
): string[] {
  const treeChar = isLast ? '└── ' : '├── '
  const pathStr = formatRoutePath(route, config, isChild)
  let compName = resolveComponentName(route, config, ctx)

  if (!compName && (route.isRoot || (!isChild && route.path === '/'))) {
    compName = 'RootLayout'
  }

  // 分组目录不占 URL 段，最终路径里看不出它来自哪里；这里把分组链标注出来，
  // 让「/pricing 为什么在顶层」这类疑问在预览里一眼可见
  const groupStr = route.groupChain?.length
    ? `  [group: ${route.groupChain.join('/')}]`
    : ''
  // 布局容器节点（`isLayout`）的 element/component 是**布局组件**而非页面，最终产物里
  // 它只是外壳（同目录页面被下推成 index 子路由）。标注出来，否则它与普通页面节点
  // 在树里长得一样，「为什么 /order 这一层挂的是 __layout__」无从判断。
  const layoutStr = route.isLayout ? '  [layout]' : ''
  const line = `${prefix}${treeChar}${pathStr}${
    compName ? '  ' + compName : ''
  }${layoutStr}${groupStr}`
  const lines = [line]

  const childPrefix = prefix + (isLast ? '    ' : '│   ')
  const children = route.children ?? []
  children.forEach((child, i) => {
    const childIsLast = i === children.length - 1
    const childLines = renderRoute(
      child,
      config,
      ctx,
      childPrefix,
      childIsLast,
      true
    )
    lines.push(...childLines)
  })

  return lines
}

export function formatRoutesPreview(
  routes: RouteObject[],
  config: GeneratorConfig,
  ctx: PreviewContext
): string {
  const routeCount = countRoutes(routes)
  const componentCount = ctx.cachedRoutes.size

  const lines: string[] = []
  lines.push(
    `Routes preview (${routeCount} routes, ${componentCount} components)`
  )
  lines.push('')
  lines.push('Routes:')

  routes.forEach((route, i) => {
    const isLast = i === routes.length - 1
    const routeLines = renderRoute(route, config, ctx, '', isLast, false)
    lines.push(...routeLines)
  })

  const imports = Array.from(ctx.cachedConfigImports.values())
  lines.push('')
  lines.push(`Config imports (${imports.length}):`)
  for (const imp of imports) {
    lines.push(`  - ${imp.name} from ${imp.source}`)
  }

  lines.push('')
  lines.push(`Routes file: ${ctx.routesPath}`)

  return lines.join('\n')
}

export function logRoutesPreview(formatted: string): void {
  log(formatted)
}

// ============================================================
// log: 'json' 机器可读输出
// ============================================================

export interface RoutesJsonRoute {
  path: string
  index?: boolean
  component?: string
  /** 分组链（`(a)/(b)` → `['a','b']`）；无分组时不写出 */
  group?: string[]
  /** 布局容器标记（`__layout__` 织出的目录节点）；非布局节点不写出 */
  layout?: boolean
  children?: RoutesJsonRoute[]
}

export interface RoutesJsonOutput {
  framework: 'react' | 'vue'
  routesFile: string
  routeCount: number
  componentCount: number
  routes: RoutesJsonRoute[]
  components: { name: string; path: string }[]
  configImports: { name: string; source: string; kind: string }[]
}

function serializeRoute(
  route: RouteObject,
  config: GeneratorConfig,
  ctx: PreviewContext,
  isChild: boolean
): RoutesJsonRoute {
  const entry: RoutesJsonRoute = {
    path: route.path ?? ''
  }

  if (isIndexRoute(route, config, isChild)) {
    entry.index = true
  }

  if (route.groupChain?.length) {
    entry.group = route.groupChain
  }

  if (route.isLayout) {
    entry.layout = true
  }

  const compName = resolveComponentName(route, config, ctx)
  if (compName) {
    entry.component = compName
  }

  const children = route.children ?? []
  if (children.length > 0) {
    entry.children = children.map(child =>
      serializeRoute(child, config, ctx, true)
    )
  }

  return entry
}

/**
 * 将路由数据序列化为格式化的 JSON 字符串
 * @description 供 log: 'json' 模式输出，内容包含解析后的组件名、路由树、
 *              配置导入、框架与路由文件路径。以 2 空格缩进多行输出，
 *              控制台直接可读，同时仍是合法 JSON，可被工具解析。
 */
export function formatRoutesJson(
  routes: RouteObject[],
  config: GeneratorConfig,
  ctx: PreviewContext
): string {
  const output: RoutesJsonOutput = {
    framework: config.framework,
    routesFile: ctx.routesPath,
    routeCount: countRoutes(routes),
    componentCount: ctx.cachedRoutes.size,
    routes: routes.map(route => serializeRoute(route, config, ctx, false)),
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
  return JSON.stringify(output, null, 2)
}

/**
 * 输出 JSON 到控制台
 * @description 不加 [onoxm-auto-router] 前缀，保证输出为纯 JSON。
 */
export function logRoutesJson(json: string): void {
  console.log(json)
}
