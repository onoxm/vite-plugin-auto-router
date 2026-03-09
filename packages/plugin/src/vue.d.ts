import type { Plugin } from 'vite'

export interface OnoVitePluginOptions {
  pagesDir?: string
  routesFile?: string
  lazy?: boolean
}

declare function onoVitePluginAutoRoutesVue(options?: OnoVitePluginOptions): Plugin

export default onoVitePluginAutoRoutesVue
