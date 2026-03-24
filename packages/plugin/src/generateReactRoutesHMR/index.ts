import path from 'node:path'
import { writeFile } from '../utils'
import { autoRouterTemplate } from './autoRouterTemplate'
import { buildRouteTreeTemplate } from './buildRouteTreeTemplate'
import { cleanIsRootTemplate } from './cleanIsRootTemplate'
import { createBaseRoutesLazyTemplate } from './createBaseRoutesLazyTemplate'
import { createBaseRoutesTemplate } from './createBaseRoutesTemplate'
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
  useTs: boolean
) => {
  const routesDir = routesPath.split('.')[0]

  const indexTemp = indexTemplate(useTs)
  const createBaseRoutesTemp = lazy
    ? createBaseRoutesLazyTemplate(pagesDir, useTs)
    : createBaseRoutesTemplate(pagesDir, useTs)
  const formatRoutesTemp = formatRoutesTemplate(useTs)
  const buildRouteTreeTemp = buildRouteTreeTemplate(useTs)
  const cleanIsRootTemp = cleanIsRootTemplate(useTs)
  const removeEmptyChildrenTemp = removeEmptyChildrenTemplate(useTs)
  const defineConfigTemp = useTs ? defineConfigTemplate() : ''
  const getRoutesTemp = getRoutesTemplate(useTs)
  const typesTemp = typesTemplate(useTs, lazy)
  const utilsTemp = utilsTemplate(useTs)
  const autoRouterTemp = autoRouterTemplate(
    typesTemp,
    utilsTemp,
    removeEmptyChildrenTemp,
    cleanIsRootTemp,
    buildRouteTreeTemp,
    formatRoutesTemp,
    createBaseRoutesTemp,
    getRoutesTemp
  )

  writeFile(
    path.resolve(routesDir, `./index.${useTs ? 'ts' : 'js'}`),
    indexTemp
  )
  writeFile(
    path.resolve(routesDir, `./autoRouter.${useTs ? 'tsx' : 'jsx'}`),
    autoRouterTemp
  )
  defineConfigTemp &&
    writeFile(path.resolve(routesDir, './defineConfig.ts'), defineConfigTemp)
}
