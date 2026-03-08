export interface OnoVitePluginOptions {
  framework?: 'react' | 'vue'
  pagesDir?: string
  routesFile?: string
  lazy?: boolean
}

declare function onoVitePluginAutoRoutes(options?: OnoVitePluginOptions): any

export default onoVitePluginAutoRoutes
