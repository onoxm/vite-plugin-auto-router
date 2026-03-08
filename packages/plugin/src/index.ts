import fs from 'node:fs'
import path from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'
import { formatRoutesFile } from './utils'
import { generateRoutesTemplate } from './utils/generateRoutesTemplate'

export interface OnoVitePluginOptions {
  framework?: 'react' | 'vue'
  pagesDir?: string
  routesFile?: string
  lazy?: boolean
  HMR?: boolean
}

function onoVitePluginAutoRoutes(options?: OnoVitePluginOptions) {
  const {
    framework = 'react',
    pagesDir = 'src/pages',
    routesFile,
    lazy = true,
    // HMR = false
  } = options || {}

  let config: ResolvedConfig
  let projectRoot: string

  return {
    name: 'ono-vite-plugin-auto-router',
    configResolved: (resolvedConfig: ResolvedConfig) => {
      config = resolvedConfig
      projectRoot = config.root

      const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

      if (!fs.existsSync(resolvedPagesDir)) {
        throw new Error(`Pages directory not found: ${resolvedPagesDir}`)
      }

      const formattedRoutesFile = formatRoutesFile(
        framework,
        projectRoot,
        routesFile
      )

      generateRoutesTemplate(
        framework,
        pagesDir,
        projectRoot,
        formattedRoutesFile,
        lazy,
        // HMR
      )

      console.log(
        `[ono-auto-router] Routes file generated: ${formattedRoutesFile}`
      )
    }
  } satisfies Plugin
}

export default onoVitePluginAutoRoutes
