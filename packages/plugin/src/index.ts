import type { Plugin, ResolvedConfig } from 'vite'
import { formatPagesDir, generateRoutesTemplate } from './utils'

export interface OnoVitePluginOptions {
  framework?: 'react' | 'vue'
  pagesDir?: string
  routesFile?: string
  // keepHome?: boolean
  // keepRoot?: boolean
  lazy?: boolean
  hmr?: boolean
}

function onoVitePluginAutoRoutes(options?: OnoVitePluginOptions) {
  const {
    framework = 'react',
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
    name: 'ono-vite-plugin-auto-router',
    configResolved: (resolvedConfig: ResolvedConfig) => {
      config = resolvedConfig
      projectRoot = config.root

      generateRoutesTemplate(
        framework,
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

export default onoVitePluginAutoRoutes
