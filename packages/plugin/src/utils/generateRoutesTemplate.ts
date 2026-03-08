import { generateReactRoutes } from '../generateReactRoutes'
import { useTs } from './useTs'
import { writeFile } from './writeFile'

export const generateRoutesTemplate = async (
  framework: 'react' | 'vue',
  pagesDir: string,
  projectRoot: string,
  routesPath: string,
  lazy: boolean,
  // HMR: boolean
) => {
  const isUseTs = useTs(projectRoot)

  const temp =
    framework === 'react'
      ? await generateReactRoutes(
          pagesDir,
          projectRoot,
          routesPath,
          lazy,
          isUseTs
        )
      : ''

  writeFile(routesPath, temp)
}
