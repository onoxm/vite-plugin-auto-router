/**
 * 路由构建模块（纯函数层）
 * @description 负责将扫描到的 {组件路径, 组件占位符} 和 {配置路径, PageConfig} 映射
 *              转换为最终的 RouteObject[] 数组。
 *              处理流程：createBaseRoutes → formatRoutes → replacePaths
 *              所有函数都是纯函数：输入 → 输出，无副作用，无文件 I/O。
 *              框架差异（React/Vue）通过 FrameworkConfig 配置对象统一驱动。
 *              路由树构建与格式化逻辑在 ./route-tree.ts 中。
 */

import { extractIdentifier, replaceBracketsWithColon } from '../utils'
import {
  extractGroupChain,
  formatPageModule,
  getCompPathFromConfig,
  getRawPathFromConfig,
  normalizePath,
  stripGroupSegments
} from './route-paths'
import {
  assertNoDuplicatePaths,
  assertNoGroupedNotFound,
  handleRootRoute,
  processRoutes
} from './route-tree'
import type { PageConfigBase } from './scanner'

// 注：路径工具（route-paths）、转换函数（route-transforms）与路由树构建（route-tree）
// 已拆分为独立文件，**不再从本文件转发**。这层 re-export 在生产代码里只有 `replacePaths`
// 一个消费方（generator，现已直引 route-transforms），其余 10 个名字的消费者是
// packages/test 的 routes 用例 —— 转发会掩盖各符号真实的归属模块，也让「谁依赖谁」看不出
// 方向。测试已改为直引真实模块，转发层随之删除。

// ============================================================================
// 类型定义
// ============================================================================

export interface RouteObject {
  /**
   * 路由路径
   * @description 可选而非必填：React 的 index 路由由 `route-transforms` 产出为
   *              `{ index: true, element }`，其中没有 `path`；Vue 的 index 路由
   *              `path` 为空串。读到 `undefined` 的消费点需自行兜底
   *              （`preview` 用 `path || '/'`）。
   */
  path?: string
  index?: boolean
  element?: unknown
  component?: unknown
  children?: RouteObject[]
  type?: 'single' | 'wrap'
  replacePath?: string
  /**
   * 分组链
   * @description 所在分组目录的名字（按层级顺序，去掉外层括号），如
   *              `order/(detail)/x` → `['detail']`。分组段不进入最终 `path`
   *              （见 `stripGroupSegments`），该字段仅供组内布局挂载与预览展示
   *              使用；无分组时不写入。
   */
  groupChain?: string[]
  isRoot?: boolean
  [key: string]: unknown
}

export interface FrameworkConfig {
  componentKey: string
  /**
   * 组件扩展名，按 TS / JS 分别给出
   * @description 取代原先 `string[]` 的「索引 0 是 ts、1 是 js」隐式契约 ——
   *              后者靠位置约定维护，Vue 只有 `.vue` 一个元素时还要靠
   *              `?? componentExts[0]` 兜底，顺序一旦改动就会静默取错扩展名。
   */
  componentExts: { ts: string; js: string }
  notFoundPath: string
  indexKey: string
  indexValue: string | boolean
  normalizedIndexExts: string[]
  checkComponentExists?: boolean
}

// ============================================================================
// 创建基础路由（从组件和配置映射生成）
// ============================================================================

export interface CreateBaseRoutesInput {
  pagesComponent: Record<string, string>
  pagesConfig: Record<string, PageConfigBase>
  pagesDir: string
  isTs: boolean
  keepHome: boolean
  keepRoot: boolean
  config: FrameworkConfig
  configPattern: string
  /** 预计算的 identifier，避免重复调用 extractIdentifier */
  identifier?: string
}

/**
 * 根据扫描到的组件和配置文件映射，生成基础路由数组
 * @description 纯函数：仅依赖输入参数，无副作用
 */
export const createBaseRoutes = (
  input: CreateBaseRoutesInput
): (RouteObject & { isRoot?: boolean })[] => {
  const {
    pagesComponent,
    pagesConfig,
    pagesDir,
    isTs,
    keepHome,
    keepRoot,
    config,
    configPattern,
    identifier: precomputedIdentifier
  } = input

  const identifier = precomputedIdentifier ?? extractIdentifier(configPattern)
  const result: (RouteObject & { isRoot?: boolean })[] = []

  for (const [pagePath, page] of formatPageModule(
    pagesComponent,
    pagesConfig,
    isTs,
    config,
    identifier
  )) {
    const compPath = getCompPathFromConfig(pagePath, isTs, config, identifier)

    if (config.checkComponentExists && !pagesComponent[compPath]) continue

    const rawPath =
      getRawPathFromConfig(pagePath, `/${pagesDir}`, isTs, identifier) || '/'
    // 分组目录 `(name)` 不占 URL 段：在派生阶段就剥掉分组段，让 `order/(detail)/x`
    // 与 `order/x` 得到完全一致的最终路径与树形（建树、判重、`[currentPath]` 都只认
    // 最终路径）。分组归属不丢，另挂到 `groupChain` 上供组内布局使用。
    const groupChain = extractGroupChain(rawPath)
    const processedPath = replaceBracketsWithColon(stripGroupSegments(rawPath))
    const routePath = normalizePath(
      processedPath,
      keepHome,
      keepRoot,
      config.notFoundPath
    )

    const { path: replacePath, ...rest } = page

    result.push(
      Object.assign(
        {
          path: routePath,
          isRoot: keepRoot ? false : processedPath === '/__root__',
          [config.componentKey]: pagesComponent[compPath],
          ...rest
        },
        replacePath ? { replacePath } : {},
        groupChain.length > 0 ? { groupChain } : {}
      )
    )
  }

  return result
}

// ============================================================================
// 路由格式化总入口
// 树构建与 root/home/404 处理逻辑在 ./route-tree.ts
// ============================================================================

/**
 * 路由格式化总入口：root 路由检测 → 树结构构建 → children 清理
 * @description 根据是否含 isRoot 标记分流到 handleRootRoute 或 processRoutes
 */
export const formatRoutes = (
  routes: (RouteObject & { isRoot?: boolean })[],
  config: FrameworkConfig
): RouteObject[] => {
  // 在建树/分流之前先拦掉分组内的 404：isRoot 分支会把 notFoundPath 当成全局 404 路由
  // 挑走，一旦放行，报错会变成一条与真实原因无关的文案
  assertNoGroupedNotFound(routes, config)

  if (routes.some(r => r.isRoot)) return handleRootRoute(routes, config)

  assertNoDuplicatePaths(routes, config)

  return processRoutes(routes, config)
}
