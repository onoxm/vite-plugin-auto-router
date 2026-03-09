import fs from 'node:fs'
import path from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'
import { generateReactRoutes } from './generateReactRoutes'
import { formatRoutesFile, useTs, writeFile } from './utils'

export interface OnoVitePluginOptions {
  pagesDir?: string
  routesFile?: string
  lazy?: boolean
}

function onoVitePluginAutoRoutesReact(options?: OnoVitePluginOptions) {
  const { pagesDir = 'src/pages', routesFile, lazy = true } = options || {}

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

      const isUseTs = useTs(projectRoot)

      const temp = await generateReactRoutes(
        pagesDir,
        projectRoot,
        formattedRoutesFile,
        lazy,
        isUseTs
      )

      writeFile(formattedRoutesFile, temp)

      console.log(
        `[ono-auto-router] Routes file generated: ${formattedRoutesFile}`
      )
    }
  } satisfies Plugin
}

export default onoVitePluginAutoRoutesReact
