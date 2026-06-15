import fs from 'node:fs'
import path from 'node:path'
import { deleteDir, deleteFile, formatRoutesFile, useTs } from '../utils'
import { generateRoutes, reactAdapter, vueAdapter } from './generator'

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
  configPattern?: string
  onGenerated?: (filePaths: string[]) => Promise<void> | void
  action?: 'generate' | 'update'
}

export const generateRoutesTemplate = async ({
  framework,
  pagesDir,
  projectRoot,
  routesFile,
  keepHome = false,
  keepRoot = false,
  lazy = true,
  configPattern = '/**/*.config.{js,ts}',
  onGenerated,
  action = 'generate'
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

  generateRoutes({
    routesPath: formattedRoutesFile,
    lazy,
    isTs,
    keepHome,
    keepRoot,
    config: GENERATE_ROUTES[framework].adapter,
    configPattern,
    resolvedPagesDir,
    projectRoot
  })

  const actionText = action === 'update' ? 'updated' : 'generated'
  console.log(
    `[ono-auto-router] Routes file ${actionText}: ${formattedRoutesFile}`
  )

  await onGenerated?.([formattedRoutesFile])
}
