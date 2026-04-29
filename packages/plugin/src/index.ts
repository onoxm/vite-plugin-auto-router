import type { Plugin, ResolvedConfig } from 'vite'
import { formatPagesDir, generateRoutesTemplate } from './utils'

export interface OnoVitePluginOptions {
  framework?: 'react' | 'vue'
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

function onoVitePluginAutoRoutes(options?: OnoVitePluginOptions) {
  const {
    framework = 'react',
    pagesDir = './src/pages',
    routesFile,
    keepHome = false,
    keepRoot = false,
    lazy = true,
    hmr,
    developmentHmr = true,
    productionHmr = false,
    onGenerated
  } = options || {}

  let config: ResolvedConfig
  let projectRoot: string

  return {
    name: 'ono-vite-plugin-auto-router',
    configResolved: async (resolvedConfig: ResolvedConfig) => {
      config = resolvedConfig
      projectRoot = config.root

      const formattedHmr =
        config.command === 'serve'
          ? hmr || developmentHmr
          : hmr || productionHmr

      generateRoutesTemplate(
        framework,
        formatPagesDir(pagesDir),
        projectRoot,
        routesFile,
        keepHome,
        keepRoot,
        lazy,
        formattedHmr,
        onGenerated
      )
    }
  } satisfies Plugin
}

export default onoVitePluginAutoRoutes
