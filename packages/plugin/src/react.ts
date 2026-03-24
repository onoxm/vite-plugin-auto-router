import type { Plugin, ResolvedConfig } from 'vite'
import { generateRoutesTemplate } from './utils'

export interface OnoVitePluginOptions {
  pagesDir?: string
  routesFile?: string
  lazy?: boolean
  hmr?: boolean
}

function onoVitePluginAutoRoutesReact(options?: OnoVitePluginOptions) {
  const {
    pagesDir = 'src/pages',
    routesFile,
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
        pagesDir,
        projectRoot,
        routesFile,
        lazy,
        hmr
      )
    }
  } satisfies Plugin
}

export default onoVitePluginAutoRoutesReact
