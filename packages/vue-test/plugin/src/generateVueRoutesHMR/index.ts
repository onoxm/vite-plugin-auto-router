import fs from 'node:fs'
import path from 'node:path'
import { writeFile } from '../utils'
import { buildRouteTreeTemplate } from './buildRouteTreeTemplate'
import { cleanIsRootTemplate } from './cleanIsRootTemplate'
import { createRoutesLazyTemplate } from './createRoutesLazyTemplate'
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
  lazy: boolean,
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
  const createRoutesTemp = lazy
    ? createRoutesLazyTemplate(pagesDir, useTs)
    : createRoutesTemplate(pagesDir, useTs)
  const buildRouteTreeTemp = buildRouteTreeTemplate(useTs)
  const cleanIsRootTemp = cleanIsRootTemplate(useTs)
  const removeEmptyChildrenTemp = removeEmptyChildrenTemplate(useTs)
  const defineConfigTemp = useTs ? defineConfigTemplate() : ''
  const getRoutesTemp = getRoutesTemplate()
  const typesTemp = useTs ? typesTemplate() : ''
  const utilsTemp = utilsTemplate(useTs)

  writeFile(path.resolve(routesDir, './index.ts'), indexTemp)
  writeFile(path.resolve(routesDir, './createRoutes.tsx'), createRoutesTemp)
  writeFile(path.resolve(routesDir, './buildRouteTree.ts'), buildRouteTreeTemp)
  writeFile(path.resolve(routesDir, './cleanIsRoot.ts'), cleanIsRootTemp)
  writeFile(
    path.resolve(routesDir, './removeEmptyChildren.ts'),
    removeEmptyChildrenTemp
  )
  defineConfigTemp &&
    writeFile(path.resolve(routesDir, './defineConfig.ts'), defineConfigTemp)
  typesTemp && writeFile(path.resolve(routesDir, './types.ts'), typesTemp)
  writeFile(path.resolve(routesDir, './getRoutes.ts'), getRoutesTemp)
  writeFile(path.resolve(routesDir, './utils.ts'), utilsTemp)
}
