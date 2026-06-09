import fs from 'node:fs'
import path from 'node:path'
import { deleteDir, deleteFile, formatRoutesFile, useTs } from '../utils'
import { reactAdapter, vueAdapter } from './framework-config'
import { generateRoutes } from './generator'
import { generateHMRRoutes } from './hmr'

const ROUTER_FILE_EXTENSIONS = ['.js', '.ts', '.jsx', '.tsx'] as const

const deleteRoutesFile = (routesDir: string) => {
  for (const suffix of ROUTER_FILE_EXTENSIONS) {
    deleteFile(routesDir + suffix)
  }
  deleteDir(routesDir)
}

const GENERATE_ROUTES = {
  react: {
    adapter: reactAdapter
  },
  vue: {
    adapter: vueAdapter
  }
} as const

export interface GenerateRoutesTemplateParams {
  framework: 'react' | 'vue'
  pagesDir: string
  projectRoot: string
  routesFile?: string
  keepHome?: boolean
  keepRoot?: boolean
  lazy?: boolean
  hmr?: boolean
  configPattern?: string
  onGenerated?: (filePaths: string[]) => Promise<void> | void
}

export const generateRoutesTemplate = ({
  framework,
  pagesDir,
  projectRoot,
  routesFile,
  keepHome = false,
  keepRoot = false,
  lazy = true,
  hmr = false,
  configPattern = '/**/*.config.{js,ts}',
  onGenerated
}: GenerateRoutesTemplateParams) => {
  const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

  if (!fs.existsSync(resolvedPagesDir)) {
    throw new Error(`Pages directory not found: ${resolvedPagesDir}`)
  }

  const formattedRoutesFile = formatRoutesFile(
    framework,
    projectRoot,
    routesFile
  )

  const parsedRoutesPath = path.parse(formattedRoutesFile)
  const routesDir = path.join(parsedRoutesPath.dir, parsedRoutesPath.name)
  const isTs = useTs(projectRoot)

  deleteRoutesFile(routesDir)

  const commonParams = {
    pagesDir,
    routesPath: formattedRoutesFile,
    lazy,
    isTs,
    keepHome,
    keepRoot,
    config: GENERATE_ROUTES[framework].adapter,
    configPattern
  }

  if (hmr) {
    generateHMRRoutes({
      framework,
      ...commonParams
    })
  } else {
    generateRoutes({
      ...commonParams,
      resolvedPagesDir,
      projectRoot
    })
  }

  const frameworkConfig = GENERATE_ROUTES[framework].adapter
  const autoRouterExtension = isTs
    ? frameworkConfig.autoRouterExts.ts
    : frameworkConfig.autoRouterExts.js
  const generatedFilePath = hmr
    ? path.resolve(routesDir, `./autoRouter${autoRouterExtension}`)
    : formattedRoutesFile

  console.log(`[ono-auto-router] Routes file generated: ${generatedFilePath}`)

  onGenerated?.([generatedFilePath])
}
