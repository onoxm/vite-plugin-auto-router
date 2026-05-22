/**
 * 路由模板生成入口
 * @description 统一的路由生成入口，处理文件清理、路径解析等前置工作
 */

import fs from 'node:fs'
import path from 'node:path'
import {
  generateReactRoutes,
  generateReactRoutesHMR
} from '../generators/react'
import { generateVueRoutes, generateVueRoutesHMR } from '../generators/vue'
import { deleteDir, deleteFile, formatRoutesFile, useTs } from '../utils'

interface GenerateRoutesParams {
  pagesDir: string
  resolvedPagesDir: string
  projectRoot: string
  routesPath: string
  lazy: boolean
  useTs: boolean
  keepHome: boolean
  keepRoot: boolean
  configPattern: string
}

const GENERATE_ROUTES = {
  react: {
    hmr: ({
      pagesDir,
      projectRoot,
      routesPath,
      lazy,
      useTs,
      keepHome,
      keepRoot,
      configPattern
    }: GenerateRoutesParams) =>
      generateReactRoutesHMR(
        pagesDir,
        projectRoot,
        routesPath,
        lazy,
        useTs,
        keepHome,
        keepRoot,
        configPattern
      ),
    normal: generateReactRoutes
  },
  vue: {
    hmr: ({
      pagesDir,
      projectRoot,
      routesPath,
      lazy,
      useTs,
      keepHome,
      keepRoot,
      configPattern
    }: GenerateRoutesParams) =>
      generateVueRoutesHMR(
        pagesDir,
        projectRoot,
        routesPath,
        lazy,
        useTs,
        keepHome,
        keepRoot,
        configPattern
      ),
    normal: generateVueRoutes
  }
}

const suffixArray = ['.js', '.ts', '.jsx', '.tsx'] as const
const deleteRoutesFile = (routesDir: string) => {
  for (const suffix of suffixArray) {
    deleteFile(routesDir + suffix)
  }
  deleteDir(routesDir)
}

/**
 * 生成路由文件主函数
 * @description 执行：清理旧文件 → 解析配置 → 生成路由 → 回调通知
 */
export const generateRoutesTemplate = (
  framework: 'react' | 'vue',
  pagesDir: string,
  projectRoot: string,
  routesFile: string | undefined,
  keepHome: boolean,
  keepRoot: boolean,
  lazy: boolean,
  hmr: boolean,
  configPattern: string,
  onGenerated?: (filePaths: string[]) => Promise<void> | void
) => {
  const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

  if (!fs.existsSync(resolvedPagesDir)) {
    throw new Error(`Pages directory not found: ${resolvedPagesDir}`)
  }

  const formattedRoutesFile = formatRoutesFile(
    framework,
    projectRoot,
    routesFile
  )

  const routesDir = formattedRoutesFile.split('.')[0]
  const isTs = useTs(projectRoot)

  deleteRoutesFile(routesDir)

  const params: GenerateRoutesParams = {
    pagesDir,
    resolvedPagesDir,
    projectRoot,
    routesPath: formattedRoutesFile,
    lazy,
    useTs: isTs,
    keepHome,
    keepRoot,
    configPattern
  }

  if (hmr) {
    GENERATE_ROUTES[framework].hmr(params)
  } else {
    GENERATE_ROUTES[framework].normal(
      pagesDir,
      resolvedPagesDir,
      projectRoot,
      formattedRoutesFile,
      lazy,
      isTs,
      keepHome,
      keepRoot,
      configPattern
    )
  }

  const generatedFilePath = hmr
    ? path.resolve(
        formattedRoutesFile.replace('.tsx', '').replace('.ts', ''),
        `./autoRouter${framework === 'react' ? '.tsx' : '.ts'}`
      )
    : formattedRoutesFile

  console.log(`[ono-auto-router] Routes file generated: ${generatedFilePath}`)

  onGenerated?.([generatedFilePath])
}
