/**
 * 热模块替换生成器
 * @description 生成支持 HMR 的路由模块，用于开发环境
 */

import path from 'node:path'
import { renderTemplate, writeFile } from '../utils'

export interface HMRConfig {
  framework: 'react' | 'vue'
  pagesDir: string
  projectRoot: string
  routesPath: string
  lazy: boolean
  useTs: boolean
  keepHome: boolean
  keepRoot: boolean
  createRoutesTemplate?: string
}

/**
 * 生成 HMR 路由模块
 * @description 使用 EJS 模板生成支持热更新的路由代码
 */
export const generateHMRRoutes = (config: HMRConfig) => {
  const {
    framework,
    pagesDir,
    projectRoot,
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
    writeFile(path.resolve(routesDir, './index.ts'), indexTemp, projectRoot)
    writeFile(
      path.resolve(routesDir, `./autoRouter${autoRouterExtension}`),
      autoRouterTemp,
      projectRoot
    )
    writeFile(
      path.resolve(routesDir, './defineConfig.ts'),
      defineConfigTemp,
      projectRoot
    )
  } else {
    writeFile(routesPath, autoRouterTemp, projectRoot)
  }
}
