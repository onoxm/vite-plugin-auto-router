/**
 * 热模块替换生成器
 * @description 生成支持 HMR 的路由模块，用于开发环境
 */

import path from 'node:path'
import { extractIdentifier, renderTemplate, writeFile } from '../utils'
import type { GeneratorConfig } from './generator'

export interface HMRConfig {
  framework: 'react' | 'vue'
  pagesDir: string
  routesPath: string
  lazy: boolean
  isTs: boolean
  keepHome: boolean
  keepRoot: boolean
  createRoutesTemplate?: string
  config: GeneratorConfig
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
    routesPath,
    lazy,
    isTs,
    keepHome,
    keepRoot,
    createRoutesTemplate,
    config: frameworkConfig,
    configPattern
  } = config
  const identifier = extractIdentifier(configPattern)
  // 预先处理 configPattern，去掉开头的斜杠，避免在模板中使用正则表达式
  const processedConfigPattern = configPattern.replace(/^\/+/, '')

  const parsedRoutesPath = path.parse(routesPath)
  const routesDir = path.join(parsedRoutesPath.dir, parsedRoutesPath.name)

  const indexTemp = renderTemplate(`${framework}/hmr/index.ejs`, {
    isTs
  })
  const defineConfigTemp = isTs
    ? renderTemplate(`${framework}/hmr/defineConfig.ejs`, {})
    : ''
  const getRoutesTemp = renderTemplate(`${framework}/hmr/getRoutes.ejs`, {})
  const removeEmptyChildrenTemp = renderTemplate(
    `${framework}/hmr/removeEmptyChildren.ejs`,
    { isTs }
  )
  const utilsTemp = renderTemplate(`${framework}/hmr/utils.ejs`, {
    isTs
  })
  const typesTemp =
    framework === 'react'
      ? renderTemplate(`${framework}/hmr/types.ejs`, {
          isTs,
          lazy,
          keepRoot
        })
      : isTs
        ? renderTemplate(`${framework}/hmr/types.ejs`, {
            isTs,
            lazy
          })
        : ''
  const cleanIsRootTemp = keepRoot
    ? ''
    : renderTemplate(`${framework}/hmr/cleanIsRoot.ejs`, { isTs })
  const buildRouteTreeTemp = renderTemplate(
    `${framework}/hmr/buildRouteTree.ejs`,
    {
      isTs,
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
        isTs,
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
      isTs,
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

  const autoRouterExtension = isTs
    ? frameworkConfig.autoRouterExts.ts
    : frameworkConfig.autoRouterExts.js

  if (isTs) {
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
