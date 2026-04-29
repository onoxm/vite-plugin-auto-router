import type { Plugin } from 'vite'

export interface OnoVitePluginOptions {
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

declare function onoVitePluginAutoRoutesReact(
  options?: OnoVitePluginOptions
): Plugin

export default onoVitePluginAutoRoutesReact
