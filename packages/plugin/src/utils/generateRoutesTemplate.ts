import fs from 'node:fs'
import path from 'node:path'
import { generateReactRoutes } from '../generateReactRoutes'
import { generateReactRoutesHMR } from '../generateReactRoutesHMR'
import { generateVueRoutes } from '../generateVueRoutes/index'
import { generateVueRoutesHMR } from '../generateVueRoutesHMR'
import { formatRoutesFile } from '../utils'
import { deleteDir, deleteFile } from './deleteFile'
import { useTs } from './useTs'

const GENERATE_ROUTES = {
  react: {
    hmr: (
      pagesDir: string,
      _resolvedPagesDir: string,
      _projectRoot: string,
      routesPath: string,
      lazy: boolean,
      useTs: boolean,
      keepHome: boolean,
      keepRoot: boolean
    ) =>
      generateReactRoutesHMR(
        pagesDir,
        routesPath,
        lazy,
        useTs,
        keepHome,
        keepRoot
      ),
    normal: generateReactRoutes
  },
  vue: {
    hmr: (
      pagesDir: string,
      _resolvedPagesDir: string,
      _projectRoot: string,
      routesPath: string,
      lazy: boolean,
      useTs: boolean,
      keepHome: boolean,
      keepRoot: boolean
    ) =>
      generateVueRoutesHMR(
        pagesDir,
        routesPath,
        lazy,
        useTs,
        keepHome,
        keepRoot
      ),
    normal: generateVueRoutes
  }
}

const suffixArray = ['.js', '.ts', '.jsx', '.tsx'] as const
const deleteRoutesFile = (routesDir: string) => {
  for (const suffix of suffixArray) {
    deleteFile(routesDir + suffix)
  }
  deleteDir(routesDir)
}

export const generateRoutesTemplate = (
  framework: 'react' | 'vue',
  pagesDir: string,
  projectRoot: string,
  routesFile: string | undefined,
  keepHome: boolean,
  keepRoot: boolean,
  lazy: boolean,
  hmr: boolean,
  onGenerated?: (filePaths: string[]) => Promise<void> | void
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

  const routesDir = formattedRoutesFile.split('.')[0]

  deleteRoutesFile(routesDir)

  GENERATE_ROUTES[framework][hmr ? 'hmr' : 'normal'](
    pagesDir,
    resolvedPagesDir,
    projectRoot,
    formattedRoutesFile,
    lazy,
    useTs(projectRoot),
    keepHome,
    keepRoot
  )

  const generatedFilePath = hmr
    ? path.resolve(
        formattedRoutesFile.replace('.tsx', '').replace('.ts', ''),
        `./autoRouter${framework === 'react' ? '.tsx' : '.ts'}`
      )
    : formattedRoutesFile

  console.log(`[ono-auto-router] Routes file generated: ${generatedFilePath}`)

  onGenerated?.([generatedFilePath])
}
