import fs from 'node:fs'
import path from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'
import { formatRoutesFile, generateRoutesTemplate } from './utils'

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

      const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

      if (!fs.existsSync(resolvedPagesDir)) {
        throw new Error(`Pages directory not found: ${resolvedPagesDir}`)
      }

      const formattedRoutesFile = formatRoutesFile(
        'react',
        projectRoot,
        routesFile
      )

      generateRoutesTemplate(
        'react',
        pagesDir,
        projectRoot,
        formattedRoutesFile,
        lazy,
        hmr
      )

      console.log(
        `[ono-auto-router] Routes file generated: ${formattedRoutesFile}`
      )
    }
  } satisfies Plugin
}

export default onoVitePluginAutoRoutesReact
