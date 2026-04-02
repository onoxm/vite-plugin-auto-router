import fs from 'node:fs'
import path from 'node:path'
import { generateReactRoutes } from '../generateReactRoutes'
import { generateReactRoutesHMR } from '../generateReactRoutesHMR'
import { generateVueRoutes } from '../generateVueRoutes/index'
import { generateVueRoutesHMR } from '../generateVueRoutesHMR'
import { formatRoutesFile } from '../utils'
import { deleteDir, deleteFile } from './deleteFile'
import { useTs } from './useTs'

export const generateRoutesTemplate = (
  framework: 'react' | 'vue',
  pagesDir: string,
  projectRoot: string,
  routesFile: string | undefined,
  keepHome: boolean,
  keepRoot: boolean,
  lazy: boolean,
  hmr: boolean
) => {
  const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

  if (!fs.existsSync(resolvedPagesDir)) {
    throw new Error(`Pages directory not found: ${resolvedPagesDir}`)
  }

  const formattedRoutesFile = formatRoutesFile(
    framework,
    projectRoot,
    routesFile
  )

  const isUseTs = useTs(projectRoot)

  const routesDir = formattedRoutesFile.split('.')[0]

  deleteFile(routesDir + '.js')
  deleteFile(routesDir + '.ts')
  deleteFile(routesDir + '.jsx')
  deleteFile(routesDir + '.tsx')
  deleteDir(routesDir)

  framework === 'react'
    ? hmr
      ? generateReactRoutesHMR(
          pagesDir,
          formattedRoutesFile,
          lazy,
          isUseTs,
          keepHome,
          keepRoot
        )
      : generateReactRoutes(
          pagesDir,
          resolvedPagesDir,
          projectRoot,
          formattedRoutesFile,
          lazy,
          isUseTs,
          keepHome,
          keepRoot
        )
    : hmr
      ? generateVueRoutesHMR(
          pagesDir,
          formattedRoutesFile,
          isUseTs,
          lazy,
          keepHome,
          keepRoot
        )
      : generateVueRoutes(
          pagesDir,
          resolvedPagesDir,
          projectRoot,
          formattedRoutesFile,
          lazy,
          isUseTs,
          keepHome,
          keepRoot
        )

  console.log(
    `[ono-auto-router] Routes file generated: ${hmr ? path.resolve(formattedRoutesFile.replace('.tsx', '').replace('.ts', ''), `./autoRouter${framework === 'react' ? '.tsx' : '.ts'}`) : formattedRoutesFile}`
  )
}
