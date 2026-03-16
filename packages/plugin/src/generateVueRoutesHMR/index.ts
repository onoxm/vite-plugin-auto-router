import fs from 'node:fs'
import path from 'node:path'
import { writeFile } from '../utils'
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
  projectRoot: string,
  routesPath: string,
  useTs: boolean
) => {
  const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

  if (!fs.existsSync(resolvedPagesDir)) {
    throw new Error(
      `[ono-auto-router] Pages directory does not exist: ${resolvedPagesDir}`
    )
  }

  const routesDir = routesPath.split('.')[0]

  const indexTemp = indexTemplate(useTs)
  const createRoutesTemp = createRoutesTemplate(pagesDir, useTs)
  const buildRouteTreeTemp = buildRouteTreeTemplate(useTs)
  const cleanIsRootTemp = cleanIsRootTemplate(useTs)
  const removeEmptyChildrenTemp = removeEmptyChildrenTemplate(useTs)
  const defineConfigTemp = useTs ? defineConfigTemplate() : ''
  const getRoutesTemp = getRoutesTemplate()
  const typesTemp = useTs ? typesTemplate() : ''
  const utilsTemp = utilsTemplate(useTs)

  writeFile(
    path.resolve(routesDir, `./index.${useTs ? 'ts' : 'js'}`),
    indexTemp
  )
  writeFile(
    path.resolve(routesDir, `./createRoutes.${useTs ? 'ts' : 'js'}`),
    createRoutesTemp
  )
  writeFile(
    path.resolve(routesDir, `./buildRouteTree.${useTs ? 'ts' : 'js'}`),
    buildRouteTreeTemp
  )
  writeFile(
    path.resolve(routesDir, `./cleanIsRoot.${useTs ? 'ts' : 'js'}`),
    cleanIsRootTemp
  )
  writeFile(
    path.resolve(routesDir, `./removeEmptyChildren.${useTs ? 'ts' : 'js'}`),
    removeEmptyChildrenTemp
  )
  defineConfigTemp &&
    writeFile(path.resolve(routesDir, './defineConfig.ts'), defineConfigTemp)
  typesTemp && writeFile(path.resolve(routesDir, './types.ts'), typesTemp)
  writeFile(
    path.resolve(routesDir, `./getRoutes.${useTs ? 'ts' : 'js'}`),
    getRoutesTemp
  )
  writeFile(
    path.resolve(routesDir, `./utils.${useTs ? 'ts' : 'js'}`),
    utilsTemp
  )
}
