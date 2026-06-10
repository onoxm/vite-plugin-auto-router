/**
 * 路由处理 — 向后兼容层
 * @description 核心逻辑已迁移至 shared-routes.ts。
 *              本文件保留原 API 签名，避免破坏 generator.ts 和其他调用方。
 */

import type { PageConfigBase } from './scanner'
import {
  buildRouteTree as buildRouteTreeShared,
  cleanIsRoot as cleanIsRootShared,
  createBaseRoutes as createBaseRoutesShared,
  formatRoutes as formatRoutesShared,
  replacePaths as replacePathsShared,
  type FrameworkConfig as FrameworkConfigShared,
  type RouteObject as RouteObjectShared
} from './shared-routes'

// ── 类型：直接 re-export ──────────────────────────────────────────
export type RouteObject = RouteObjectShared
export type FrameworkConfig = FrameworkConfigShared

// ── 纯函数：签名完全一致，直接 re-export ────────────────────
export const buildRouteTree = buildRouteTreeShared
export const cleanIsRoot = cleanIsRootShared
export const formatRoutes = formatRoutesShared
export const replacePaths = replacePathsShared

// ── 兼容层：原位置参数签名 → shared-routes 对象参数 ─────────────
// 原函数声明为 async（虽然内部无真正 await），保持 async 返回类型以兼容
export const createBaseRoutes = async (
  pagesComponent: Record<string, string>,
  pagesConfig: Record<string, PageConfigBase>,
  pagesDir: string,
  isTs: boolean,
  keepHome: boolean,
  keepRoot: boolean,
  config: FrameworkConfig,
  configPattern: string
) => {
  return createBaseRoutesShared({
    pagesComponent,
    pagesConfig,
    pagesDir,
    isTs,
    keepHome,
    keepRoot,
    config,
    configPattern
  })
}
