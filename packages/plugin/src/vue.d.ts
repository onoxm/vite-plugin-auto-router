import type { Plugin } from 'vite'

export interface OnoVitePluginOptions {
  pagesDir?: string
  routesFile?: string
  lazy?: boolean
  hmr?: boolean
}

declare function onoVitePluginAutoRoutesVue(
  options?: OnoVitePluginOptions
): Plugin

export default onoVitePluginAutoRoutesVue
