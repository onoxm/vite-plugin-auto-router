import { generateHMRRoutes } from '../core'

export const generateReactRoutesHMR = (
  pagesDir: string,
  routesPath: string,
  lazy: boolean,
  useTs: boolean,
  keepHome: boolean,
  keepRoot: boolean
) => {
  generateHMRRoutes({
    framework: 'react',
    pagesDir,
    routesPath,
    lazy,
    useTs,
    keepHome,
    keepRoot
  })
}
