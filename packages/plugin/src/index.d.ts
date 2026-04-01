export interface OnoVitePluginOptions {
  framework?: 'react' | 'vue'
  pagesDir?: string
  routesFile?: string
  // keepHome?: boolean
  // keepRoot?: boolean
  lazy?: boolean
  hmr?: boolean
}

declare function onoVitePluginAutoRoutes(options?: OnoVitePluginOptions): any

export default onoVitePluginAutoRoutes
