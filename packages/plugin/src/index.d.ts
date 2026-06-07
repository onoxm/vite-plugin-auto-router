export interface HMRConfigObject {
  development?: boolean
  production?: boolean
}

export interface OnoVitePluginOptions {
  framework?: 'react' | 'vue'
  pagesDir?: string
  routesFile?: string
  keepHome?: boolean
  keepRoot?: boolean
  lazy?: boolean
  hmr?: boolean | HMRConfigObject
  /** @deprecated Use hmr.development instead */
  developmentHmr?: boolean
  /** @deprecated Use hmr.production instead */
  productionHmr?: boolean
  configPattern?: string
  onGenerated?: (filePaths: string[]) => Promise<void> | void
}

declare function onoVitePluginAutoRoutes(options?: OnoVitePluginOptions): any

export default onoVitePluginAutoRoutes
