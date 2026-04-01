import type { Plugin } from 'vite'

export interface OnoVitePluginOptions {
  pagesDir?: string
  routesFile?: string
  // keepHome?: boolean
  // keepRoot?: boolean
  lazy?: boolean
  hmr?: boolean
}

declare function onoVitePluginAutoRoutesVue(
  options?: OnoVitePluginOptions
): Plugin

export default onoVitePluginAutoRoutesVue
