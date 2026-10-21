/**
 * log:'tree' | 'json' 路由预览
 * @description 将 RouteObject[] 渲染为可读的树形摘要字符串（'tree'）
 *              或机器可读的 JSON（'json'），供 log 参数在控制台输出。
 *              与是否写盘无关，仅由 log 参数控制是否打印。
 *
 *              序列化（数出节点、判 index、解析组件名、建快照）在
 *              ./route-snapshot.ts 中，本文件只负责**渲染**：tree 与 json
 *              消费同一份快照，保证两者结论同源。
 *              纯函数实现：所有数据通过参数传入，无 fs/path 依赖。
 */

import { logAlways } from '../utils'
import type { GeneratorConfig } from './framework-adapters'
import type { RouteObject } from './routes-builder'
import {
  buildRouteSnapshot,
  toRoutesJson,
  type RouteSnapshotNode,
  type SnapshotContext
} from './route-snapshot'

/** 渲染所需的上下文；序列化与渲染共用同一份，故直接沿用快照上下文 */
export type PreviewContext = SnapshotContext

function renderNode(
  node: RouteSnapshotNode,
  prefix: string,
  isLast: boolean,
  isChild: boolean
): string[] {
  const treeChar = isLast ? '└── ' : '├── '
  const pathStr = node.index ? '(index)' : node.path || '/'
  let compName = node.component

  if (!compName && (node.isRoot || (!isChild && node.path === '/'))) {
    compName = 'RootLayout'
  }

  // 分组目录不占 URL 段，最终路径里看不出它来自哪里；这里把分组链标注出来，
  // 让「/pricing 为什么在顶层」这类疑问在预览里一眼可见
  const groupStr = node.group?.length
    ? `  [group: ${node.group.join('/')}]`
    : ''
  // 布局容器节点（`isLayout`）的 element/component 是**布局组件**而非页面，最终产物里
  // 它只是外壳（同目录页面被下推成 index 子路由）。标注出来，否则它与普通页面节点
  // 在树里长得一样，「为什么 /order 这一层挂的是 __layout__」无从判断。
  const layoutStr = node.layout ? '  [layout]' : ''
  const line = `${prefix}${treeChar}${pathStr}${
    compName ? '  ' + compName : ''
  }${layoutStr}${groupStr}`
  const lines = [line]

  const childPrefix = prefix + (isLast ? '    ' : '│   ')
  const children = node.children ?? []
  children.forEach((child, i) => {
    const childIsLast = i === children.length - 1
    lines.push(...renderNode(child, childPrefix, childIsLast, true))
  })

  return lines
}

export function formatRoutesPreview(
  routes: RouteObject[],
  config: GeneratorConfig,
  ctx: PreviewContext
): string {
  const snapshot = buildRouteSnapshot(routes, config, ctx)

  const lines: string[] = []
  lines.push(
    `Routes preview (${snapshot.routeCount} routes, ${snapshot.componentCount} components)`
  )
  lines.push('')
  lines.push('Routes:')

  snapshot.routes.forEach((route, i) => {
    const isLast = i === snapshot.routes.length - 1
    lines.push(...renderNode(route, '', isLast, false))
  })

  lines.push('')
  lines.push(`Config imports (${snapshot.configImports.length}):`)
  for (const imp of snapshot.configImports) {
    lines.push(`  - ${imp.name} from ${imp.source}`)
  }

  lines.push('')
  lines.push(`Routes file: ${snapshot.routesFile}`)

  return lines.join('\n')
}

export function logRoutesPreview(formatted: string): void {
  logAlways(formatted)
}

/**
 * 将路由数据序列化为格式化的 JSON 字符串
 * @description 供 log: 'json' 模式输出：把共享快照投影成契约子集后以 2 空格缩进
 *              多行输出，控制台直接可读，同时仍是合法 JSON，可被工具解析。
 */
export function formatRoutesJson(
  routes: RouteObject[],
  config: GeneratorConfig,
  ctx: PreviewContext
): string {
  return JSON.stringify(
    toRoutesJson(buildRouteSnapshot(routes, config, ctx)),
    null,
    2
  )
}

/**
 * 输出 JSON 到控制台
 * @description 不加 [onoxm-auto-router] 前缀，保证输出为纯 JSON。
 */
export function logRoutesJson(json: string): void {
  console.log(json)
}
