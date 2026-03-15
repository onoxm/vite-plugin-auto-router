import { generateReactRoutes } from '../generateReactRoutes'
import { generateReactRoutesHMR } from '../generateReactRoutesHMR'
import { generateVueRoutesHMR } from '../generateVueRoutesHMR'
import { deleteDir, deleteFile } from './deleteFile'
import { useTs } from './useTs'

export const generateRoutesTemplate = (
  framework: 'react' | 'vue',
  pagesDir: string,
  projectRoot: string,
  routesPath: string,
  lazy: boolean,
  hmr: boolean
) => {
  const isUseTs = useTs(projectRoot)

  const routesDir = routesPath.split('.')[0]

  deleteFile(routesDir + '.js')
  deleteFile(routesDir + '.ts')
  deleteFile(routesDir + '.jsx')
  deleteFile(routesDir + '.tsx')
  deleteDir(routesDir)

  framework === 'react'
    ? hmr
      ? generateReactRoutesHMR(pagesDir, projectRoot, routesPath, lazy, isUseTs)
      : generateReactRoutes(pagesDir, projectRoot, routesPath, lazy, isUseTs)
    : hmr
      ? generateVueRoutesHMR(pagesDir, projectRoot, routesPath, isUseTs)
      : generateVueRoutesHMR(pagesDir, projectRoot, routesPath, isUseTs)
}
