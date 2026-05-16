import path from 'node:path'
import { renderTemplate, writeFile } from '../utils'

export interface HMRConfig {
  framework: 'react' | 'vue'
  pagesDir: string
  routesPath: string
  lazy: boolean
  useTs: boolean
  keepHome: boolean
  keepRoot: boolean
  createRoutesTemplate?: string
}

export const generateHMRRoutes = (config: HMRConfig) => {
  const {
    framework,
    pagesDir,
    routesPath,
    lazy,
    useTs,
    keepHome,
    keepRoot,
    createRoutesTemplate
  } = config
  const routesDir = routesPath.split('.')[0]
  const frameworkPrefix = framework === 'react' ? 'react' : 'vue'

  const indexTemp = renderTemplate(`${frameworkPrefix}/hmr/index.ejs`, {
    useTs
  })
  const defineConfigTemp = useTs
    ? renderTemplate(`${frameworkPrefix}/hmr/defineConfig.ejs`, {})
    : ''
  const getRoutesTemp = renderTemplate(
    `${frameworkPrefix}/hmr/getRoutes.ejs`,
    {}
  )
  const removeEmptyChildrenTemp = renderTemplate(
    `${frameworkPrefix}/hmr/removeEmptyChildren.ejs`,
    { useTs }
  )
  const utilsTemp = renderTemplate(`${frameworkPrefix}/hmr/utils.ejs`, {
    useTs
  })
  const typesTemp = useTs
    ? renderTemplate(`${frameworkPrefix}/hmr/types.ejs`, {
        useTs,
        lazy,
        keepRoot: framework === 'react' ? keepRoot : undefined
      })
    : ''
  const cleanIsRootTemp = keepRoot
    ? ''
    : renderTemplate(`${frameworkPrefix}/hmr/cleanIsRoot.ejs`, { useTs })
  const buildRouteTreeTemp = renderTemplate(
    `${frameworkPrefix}/hmr/buildRouteTree.ejs`,
    {
      useTs,
      keepRoot: framework === 'vue' ? keepRoot : undefined
    }
  )

  let createRoutesTemp: string
  if (createRoutesTemplate) {
    createRoutesTemp = createRoutesTemplate
  } else if (framework === 'react') {
    createRoutesTemp = lazy
      ? renderTemplate(`${frameworkPrefix}/hmr/createRoutesLazy.ejs`, {
          pagesDir,
          useTs,
          keepHome,
          keepRoot
        })
      : renderTemplate(`${frameworkPrefix}/hmr/createRoutes.ejs`, {
          pagesDir,
          useTs,
          keepHome,
          keepRoot
        })
  } else {
    createRoutesTemp = renderTemplate(
      `${frameworkPrefix}/hmr/createRoutes.ejs`,
      {
        pagesDir,
        useTs,
        lazy,
        keepHome,
        keepRoot
      }
    )
  }

  let formatRoutesTemp = ''
  if (framework === 'react') {
    formatRoutesTemp = renderTemplate(
      `${frameworkPrefix}/hmr/formatRoutes.ejs`,
      {
        useTs,
        keepRoot
      }
    )
  }

  const autoRouterTemp = renderTemplate(
    `${frameworkPrefix}/hmr/autoRouter.ejs`,
    {
      typesTemp,
      utilsTemp,
      removeEmptyChildrenTemp,
      cleanIsRootTemp,
      buildRouteTreeTemp,
      formatRoutesTemp,
      createRoutesTemp,
      getRoutesTemp
    }
  )

  const autoRouterExtension = framework === 'react' && useTs ? '.tsx' : '.ts'

  if (useTs) {
    writeFile(path.resolve(routesDir, './index.ts'), indexTemp)
    writeFile(
      path.resolve(routesDir, `./autoRouter${autoRouterExtension}`),
      autoRouterTemp
    )
    writeFile(path.resolve(routesDir, './defineConfig.ts'), defineConfigTemp)
  } else {
    writeFile(routesPath, autoRouterTemp)
  }
}
