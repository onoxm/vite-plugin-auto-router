import type { Plugin } from 'vite'

export interface HMRConfigObject {
  development?: boolean
  production?: boolean
}

export interface OnoVitePluginOptions {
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

declare function onoVitePluginAutoRoutesReact(
  options?: OnoVitePluginOptions
): Plugin

export default onoVitePluginAutoRoutesReact
