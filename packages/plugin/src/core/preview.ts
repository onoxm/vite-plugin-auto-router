/**
 * log:'tree' 路由预览
 * @description 将 RouteObject[] 渲染为可读的树形摘要字符串，
 *              供 log: 'tree' 模式下在控制台输出路由树形结构。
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

  const line = `${prefix}${treeChar}${pathStr}${compName ? '  ' + compName : ''}`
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
