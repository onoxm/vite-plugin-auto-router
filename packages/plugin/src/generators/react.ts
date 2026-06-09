/**
 * React 路由生成器
 * @description 提供 React 项目的路由文件生成和热更新支持
 */
import { reactAdapter } from '../adapters/react'
import type { GenerateRoutesParams } from '../core'
import { generateHMRRoutes, generateRoutes } from '../core'

export interface GenerateReactRoutesParams {
  pagesDir: string
  resolvedPagesDir: string
  projectRoot: string
  routesPath: string
  lazy: boolean
  isTs: boolean
  keepHome: boolean
  keepRoot: boolean
  configPattern: string
}

/**
 * 生成 React 路由文件（普通模式）
 */
export const generateReactRoutes = async ({
  pagesDir,
  resolvedPagesDir,
  projectRoot,
  routesPath,
  lazy,
  isTs,
  keepHome,
  keepRoot,
  configPattern
}: GenerateReactRoutesParams) => {
  const params: GenerateRoutesParams = {
    pagesDir,
    resolvedPagesDir,
    projectRoot,
    routesPath,
    lazy,
    isTs,
    keepHome,
    keepRoot,
    config: reactAdapter,
    configPattern
  }
  return generateRoutes(params)
}

/**
 * 生成 React 路由文件（HMR 热更新模式）
 */
export const generateReactRoutesHMR = ({
  pagesDir,
  routesPath,
  lazy,
  isTs,
  keepHome,
  keepRoot,
  configPattern
}: Omit<GenerateReactRoutesParams, 'resolvedPagesDir' | 'projectRoot'>) => {
  generateHMRRoutes({
    framework: 'react',
    pagesDir,
    routesPath,
    lazy,
    isTs,
    keepHome,
    keepRoot,
    config: reactAdapter,
    configPattern
  })
}
