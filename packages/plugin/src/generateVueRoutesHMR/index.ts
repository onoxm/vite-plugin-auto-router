import path from 'node:path'
import { writeFile } from '../utils'
import { autoRouterTemplate } from './autoRouterTemplate'
import { buildRouteTreeTemplate } from './buildRouteTreeTemplate'
import { cleanIsRootTemplate } from './cleanIsRootTemplate'
import { createRoutesTemplate } from './createRoutesTemplate'
import { defineConfigTemplate } from './defineConfigTemplate'
import { getRoutesTemplate } from './getRoutesTemplate'
import { indexTemplate } from './indexTemplate'
import { removeEmptyChildrenTemplate } from './removeEmptyChildrenTemplate'
import { typesTemplate } from './typesTemplate'
import { utilsTemplate } from './utilsTemplate'

export const generateVueRoutesHMR = (
  pagesDir: string,
  routesPath: string,
  lazy: boolean,
  useTs: boolean,
  keepHome: boolean,
  keepRoot: boolean
) => {
  const routesDir = routesPath.split('.')[0]

  const indexTemp = indexTemplate(useTs)
  const createRoutesTemp = createRoutesTemplate(
    pagesDir,
    useTs,
    lazy,
    keepHome,
    keepRoot
  )
  const buildRouteTreeTemp = buildRouteTreeTemplate(useTs, keepRoot)
  const cleanIsRootTemp = keepRoot ? '' : cleanIsRootTemplate(useTs)
  const removeEmptyChildrenTemp = removeEmptyChildrenTemplate(useTs)
  const defineConfigTemp = useTs ? defineConfigTemplate() : ''
  const getRoutesTemp = getRoutesTemplate()
  const typesTemp = useTs ? typesTemplate() : ''
  const utilsTemp = utilsTemplate(useTs)
  const autoRouterTemp = autoRouterTemplate(
    typesTemp,
    utilsTemp,
    removeEmptyChildrenTemp,
    cleanIsRootTemp,
    buildRouteTreeTemp,
    createRoutesTemp,
    getRoutesTemp
  )

  if (useTs) {
    writeFile(path.resolve(routesDir, './index.ts'), indexTemp)
    writeFile(path.resolve(routesDir, './autoRouter.ts'), autoRouterTemp)
    writeFile(path.resolve(routesDir, './defineConfig.ts'), defineConfigTemp)
  } else {
    writeFile(routesPath, autoRouterTemp)
  }
}
