import type { Plugin } from 'vite'

export interface OnoVitePluginOptions {
  pagesDir?: string
  routesFile?: string
  lazy?: boolean
}

declare function onoVitePluginAutoRoutesReact(options?: OnoVitePluginOptions): Plugin

export default onoVitePluginAutoRoutesReact
