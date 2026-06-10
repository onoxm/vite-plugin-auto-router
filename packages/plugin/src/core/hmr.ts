/**
 * 热模块替换生成器
 * @description 生成支持 HMR 的路由模块，用于开发环境
 */

import path from 'node:path'
import { extractIdentifier, renderTemplate, writeFileSync } from '../utils'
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

  const sharedRoutesTemp = renderTemplate('shared-routes.ejs', {
    isTs,
    framework,
    keepRoot
  })

  const indexTemp = renderTemplate(`${framework}/hmr/index.ejs`, {
    isTs
  })
  const defineConfigTemp = isTs
    ? renderTemplate(`${framework}/hmr/defineConfig.ejs`, {})
    : ''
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

  const autoRouterTemp = renderTemplate(`${framework}/hmr/autoRouter.ejs`, {
    isTs,
    pagesDir,
    lazy,
    keepHome,
    keepRoot,
    identifier,
    configPattern: processedConfigPattern,
    sharedRoutesTemp,
    typesTemp,
    ...(createRoutesTemplate ? { createRoutesTemp: createRoutesTemplate } : {})
  })

  const autoRouterExtension = isTs
    ? frameworkConfig.autoRouterExts.ts
    : frameworkConfig.autoRouterExts.js

  if (isTs) {
    writeFileSync(path.resolve(routesDir, './index.ts'), indexTemp)
    writeFileSync(
      path.resolve(routesDir, `./autoRouter${autoRouterExtension}`),
      autoRouterTemp
    )
    writeFileSync(
      path.resolve(routesDir, './defineConfig.ts'),
      defineConfigTemp
    )
  } else {
    writeFileSync(routesPath, autoRouterTemp)
  }
}
