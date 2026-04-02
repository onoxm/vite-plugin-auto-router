import path from 'node:path'
import { writeFile } from '../utils'
import { autoRouterTemplate } from './autoRouterTemplate'
import { buildRouteTreeTemplate } from './buildRouteTreeTemplate'
import { cleanIsRootTemplate } from './cleanIsRootTemplate'
import { createRoutesLazyTemplate } from './createRoutesLazyTemplate'
import { createRoutesTemplate } from './createRoutesTemplate'
import { defineConfigTemplate } from './defineConfigTemplate'
import { formatRoutesTemplate } from './formatRoutesTemplate'
import { getRoutesTemplate } from './getRoutesTemplate'
import { indexTemplate } from './indexTemplate'
import { removeEmptyChildrenTemplate } from './removeEmptyChildrenTemplate'
import { typesTemplate } from './typesTemplate'
import { utilsTemplate } from './utilsTemplate'

export const generateReactRoutesHMR = (
  pagesDir: string,
  routesPath: string,
  lazy: boolean,
  useTs: boolean,
  keepHome: boolean,
  keepRoot: boolean
) => {
  const routesDir = routesPath.split('.')[0]

  const indexTemp = indexTemplate(useTs)
  const createRoutesTemp = lazy
    ? createRoutesLazyTemplate(pagesDir, useTs, keepHome, keepRoot)
    : createRoutesTemplate(pagesDir, useTs, keepHome, keepRoot)
  const formatRoutesTemp = formatRoutesTemplate(useTs, keepRoot)
  const buildRouteTreeTemp = buildRouteTreeTemplate(useTs)
  const cleanIsRootTemp = keepRoot ? '' : cleanIsRootTemplate(useTs)
  const removeEmptyChildrenTemp = removeEmptyChildrenTemplate(useTs)
  const defineConfigTemp = useTs ? defineConfigTemplate() : ''
  const getRoutesTemp = getRoutesTemplate(useTs)
  const typesTemp = typesTemplate(useTs, lazy, keepRoot)
  const utilsTemp = utilsTemplate(useTs)
  const autoRouterTemp = autoRouterTemplate(
    typesTemp,
    utilsTemp,
    removeEmptyChildrenTemp,
    cleanIsRootTemp,
    buildRouteTreeTemp,
    formatRoutesTemp,
    createRoutesTemp,
    getRoutesTemp
  )

  if (useTs) {
    writeFile(path.resolve(routesDir, './index.ts'), indexTemp)
    writeFile(path.resolve(routesDir, './autoRouter.tsx'), autoRouterTemp)
    writeFile(path.resolve(routesDir, './defineConfig.ts'), defineConfigTemp)
  } else {
    writeFile(routesPath, autoRouterTemp)
  }
}
