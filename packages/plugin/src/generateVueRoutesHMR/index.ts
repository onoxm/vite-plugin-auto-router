import { generateHMRRoutes } from '../core'

export const generateVueRoutesHMR = (
  pagesDir: string,
  routesPath: string,
  lazy: boolean,
  useTs: boolean,
  keepHome: boolean,
  keepRoot: boolean
) => {
  generateHMRRoutes({
    framework: 'vue',
    pagesDir,
    routesPath,
    lazy,
    useTs,
    keepHome,
    keepRoot
  })
}
