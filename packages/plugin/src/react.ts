import type { Plugin, ResolvedConfig } from 'vite'
import { formatPagesDir, generateRoutesTemplate } from './utils'

export interface OnoVitePluginOptions {
  pagesDir?: string
  routesFile?: string
  // keepHome?: boolean
  // keepRoot?: boolean
  lazy?: boolean
  hmr?: boolean
}

function onoVitePluginAutoRoutesReact(options?: OnoVitePluginOptions) {
  const {
    pagesDir = './src/pages',
    routesFile,
    // keepHome = false,
    // keepRoot = false,
    lazy = true,
    hmr = false
  } = options || {}

  let config: ResolvedConfig
  let projectRoot: string

  return {
    name: 'ono-vite-plugin-auto-router-react',
    configResolved: async (resolvedConfig: ResolvedConfig) => {
      config = resolvedConfig
      projectRoot = config.root

      generateRoutesTemplate(
        'react',
        formatPagesDir(pagesDir),
        projectRoot,
        routesFile,
        // keepHome,
        // keepRoot,
        lazy,
        hmr
      )
    }
  } satisfies Plugin
}

export default onoVitePluginAutoRoutesReact
