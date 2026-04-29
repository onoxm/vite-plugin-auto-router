export interface OnoVitePluginOptions {
  framework?: 'react' | 'vue'
  pagesDir?: string
  routesFile?: string
  keepHome?: boolean
  keepRoot?: boolean
  lazy?: boolean
  hmr?: boolean
  developmentHmr?: boolean
  productionHmr?: boolean
  onGenerated?: (filePaths: string[]) => Promise<void> | void
}

declare function onoVitePluginAutoRoutes(options?: OnoVitePluginOptions): any

export default onoVitePluginAutoRoutes
