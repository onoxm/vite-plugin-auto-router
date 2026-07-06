/**
 * 路由构建模块（纯函数层）
 * @description 负责将扫描到的 {组件路径, 组件占位符} 和 {配置路径, PageConfig} 映射
 *              转换为最终的 RouteObject[] 数组。
 *              处理流程：createBaseRoutes → formatRoutes → replacePaths
 *              所有函数都是纯函数：输入 → 输出，无副作用，无文件 I/O。
 *              框架差异（React/Vue）通过 FrameworkConfig 配置对象统一驱动。
 *              路由树构建与格式化逻辑在 ./route-tree.ts 中。
 */

import {
  extractIdentifier,
  hasDuplicateProperty,
  replaceBracketsWithColon
} from '../utils'
import {
  formatPageModule,
  getCompPathFromConfig,
  getRawPathFromConfig,
  normalizePath
} from './route-paths'
import { handleRootRoute, processRoutes } from './route-tree'
import type { PageConfigBase } from './scanner'

// ============================================================
// re-export：路径工具、转换函数与路由树构建已拆分到独立文件
// ============================================================

export {
  getBasename,
  getComponentExt,
  getCompPathFromConfig,
  getConfigFileName,
  getDirname,
  getRawPathFromConfig,
  normalizePath
} from './route-paths'
export {
  cleanIsRoot,
  removeEmptyChildren,
  replacePaths
} from './route-transforms'
export { buildRouteTree } from './route-tree'

// ============================================================================
// 类型定义
// ============================================================================

export interface RouteObject {
  path: string
  index?: boolean
  element?: unknown
  component?: unknown
  children?: RouteObject[]
  type?: 'single' | 'wrap'
  replacePath?: string
  isRoot?: boolean
  [key: string]: unknown
}

export interface FrameworkConfig {
  componentKey: string
  componentExts: string[]
  notFoundPath: string
  indexKey: string
  indexValue: string | boolean
  normalizedIndexExts: string[]
  autoRouterExts: { ts: string; js: string }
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
    const processedPath = replaceBracketsWithColon(rawPath)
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
        replacePath ? { replacePath } : {}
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
  if (routes.some(r => r.isRoot)) return handleRootRoute(routes, config)

  if (hasDuplicateProperty(routes, 'path'))
    throw new Error('There cannot be duplicate paths in a route')

  return processRoutes(routes, config)
}
