/**
 * 路由模板生成入口
 * @description 统一的路由生成入口，处理文件清理、路径解析等前置工作
 */

import fs from 'node:fs'
import path from 'node:path'
import { reactAdapter } from '../adapters/react'
import { vueAdapter } from '../adapters/vue'
import {
  generateReactRoutes,
  generateReactRoutesHMR
} from '../generators/react'
import type { GenerateReactRoutesParams } from '../generators/react'
import { generateVueRoutes, generateVueRoutesHMR } from '../generators/vue'
import type { GenerateVueRoutesParams } from '../generators/vue'
import { deleteDir, deleteFile, formatRoutesFile, useTs } from '../utils'

const ROUTER_FILE_EXTENSIONS = ['.js', '.ts', '.jsx', '.tsx'] as const

const deleteRoutesFile = (routesDir: string) => {
  for (const suffix of ROUTER_FILE_EXTENSIONS) {
    deleteFile(routesDir + suffix)
  }
  deleteDir(routesDir)
}

const GENERATE_ROUTES = {
  react: {
    hmr: generateReactRoutesHMR,
    normal: generateReactRoutes,
    adapter: reactAdapter
  },
  vue: {
    hmr: generateVueRoutesHMR,
    normal: generateVueRoutes,
    adapter: vueAdapter
  }
} as const

/**
 * 路由模板生成参数
 */
export interface GenerateRoutesTemplateParams {
  framework: 'react' | 'vue'
  pagesDir: string
  projectRoot: string
  routesFile?: string
  keepHome?: boolean
  keepRoot?: boolean
  lazy?: boolean
  hmr?: boolean
  configPattern?: string
  onGenerated?: (filePaths: string[]) => Promise<void> | void
}

/**
 * 生成路由文件主函数
 * @description 执行：清理旧文件 → 解析配置 → 生成路由 → 回调通知
 */
export const generateRoutesTemplate = ({
  framework,
  pagesDir,
  projectRoot,
  routesFile,
  keepHome = false,
  keepRoot = false,
  lazy = true,
  hmr = false,
  configPattern = '/**/*.config.{js,ts}',
  onGenerated
}: GenerateRoutesTemplateParams) => {
  const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

  if (!fs.existsSync(resolvedPagesDir)) {
    throw new Error(`Pages directory not found: ${resolvedPagesDir}`)
  }

  const formattedRoutesFile = formatRoutesFile(
    framework,
    projectRoot,
    routesFile
  )

  const parsedRoutesPath = path.parse(formattedRoutesFile)
  const routesDir = path.join(parsedRoutesPath.dir, parsedRoutesPath.name)
  const isTs = useTs(projectRoot)

  deleteRoutesFile(routesDir)

  const params = {
    pagesDir,
    resolvedPagesDir,
    projectRoot,
    routesPath: formattedRoutesFile,
    lazy,
    isTs,
    keepHome,
    keepRoot,
    configPattern
  }

  GENERATE_ROUTES[framework][hmr ? 'hmr' : 'normal'](
    params as GenerateReactRoutesParams | GenerateVueRoutesParams
  )

  const frameworkConfig = GENERATE_ROUTES[framework].adapter
  const autoRouterExtension = isTs
    ? frameworkConfig.autoRouterExts.ts
    : frameworkConfig.autoRouterExts.js
  const generatedFilePath = hmr
    ? path.resolve(routesDir, `./autoRouter${autoRouterExtension}`)
    : formattedRoutesFile

  console.log(`[ono-auto-router] Routes file generated: ${generatedFilePath}`)

  onGenerated?.([generatedFilePath])
}
