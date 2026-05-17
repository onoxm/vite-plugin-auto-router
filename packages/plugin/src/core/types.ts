/**
 * 路由生成器通用类型定义
 * @description 提供跨 React/Vue 共享的类型接口
 */

export interface RouteConfig {
  path?: string
  lazy?: boolean
  keepHome?: boolean
  keepRoot?: boolean
  useTs?: boolean
}

export interface PageConfigBase {
  type?: 'single' | 'wrap'
  replacePath?: string
  [key: string]: unknown
}

export interface CachedRoute {
  path: string
  componentName: string
}

export type PageConfig = Partial<Omit<PageConfigBase, 'children'>>

export interface ScanResult<T = unknown> {
  components: Record<string, T>
  configs: Record<string, PageConfigBase>
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
}

export interface ScanOptions {
  pagesDir: string
  resolvedPagesDir: string
  projectRoot: string
  targetPath: string
  useTs?: boolean
  extensions?: string[]
}
