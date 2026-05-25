/**
 * 热模块替换生成器
 * @description 生成支持 HMR 的路由模块，用于开发环境
 */

import path from 'node:path'
import { extractIdentifier, renderTemplate, writeFile } from '../utils'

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
  configPattern: string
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
    createRoutesTemplate,
    configPattern
  } = config
  const identifier = extractIdentifier(configPattern)
  // 预先处理 configPattern，去掉开头的斜杠，避免在模板中使用正则表达式
  const processedConfigPattern = configPattern.replace(/^\/+/, '')

  const routesDir = routesPath.split('.')[0]

  const indexTemp = renderTemplate(`${framework}/hmr/index.ejs`, {
    useTs
  })
  const defineConfigTemp = useTs
    ? renderTemplate(`${framework}/hmr/defineConfig.ejs`, {})
    : ''
  const getRoutesTemp = renderTemplate(`${framework}/hmr/getRoutes.ejs`, {})
  const removeEmptyChildrenTemp = renderTemplate(
    `${framework}/hmr/removeEmptyChildren.ejs`,
    { useTs }
  )
  const utilsTemp = renderTemplate(`${framework}/hmr/utils.ejs`, {
    useTs
  })
  const typesTemp = useTs
    ? renderTemplate(`${framework}/hmr/types.ejs`, {
        useTs,
        lazy,
        keepRoot: framework === 'react' ? keepRoot : undefined
      })
    : ''
  const cleanIsRootTemp = keepRoot
    ? ''
    : renderTemplate(`${framework}/hmr/cleanIsRoot.ejs`, { useTs })
  const buildRouteTreeTemp = renderTemplate(
    `${framework}/hmr/buildRouteTree.ejs`,
    {
      useTs,
      keepRoot: framework === 'vue' ? keepRoot : undefined
    }
  )

  let createRoutesTemp: string
  if (createRoutesTemplate) {
    createRoutesTemp = createRoutesTemplate
  } else {
    createRoutesTemp = renderTemplate(
      framework === 'react' && lazy
        ? 'react/hmr/createRoutesLazy.ejs'
        : `${framework}/hmr/createRoutes.ejs`,
      {
        pagesDir,
        useTs,
        lazy,
        keepHome,
        keepRoot,
        identifier,
        configPattern: processedConfigPattern
      }
    )
  }

  let formatRoutesTemp = ''
  if (framework === 'react') {
    formatRoutesTemp = renderTemplate(`${framework}/hmr/formatRoutes.ejs`, {
      useTs,
      keepRoot
    })
  }

  const autoRouterTemp = renderTemplate(`${framework}/hmr/autoRouter.ejs`, {
    typesTemp,
    utilsTemp,
    removeEmptyChildrenTemp,
    cleanIsRootTemp,
    buildRouteTreeTemp,
    formatRoutesTemp,
    createRoutesTemp,
    getRoutesTemp
  })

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
