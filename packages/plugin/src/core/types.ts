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

export interface ScanResult<T = unknown> {
  components: Record<string, T>
  configs: Record<string, PageConfigBase>
  cachedRoutes: Map<string, { path: string; componentName: string }>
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
