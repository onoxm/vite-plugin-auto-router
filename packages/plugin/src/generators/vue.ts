/**
 * Vue 路由生成器
 * @description 提供 Vue 项目的路由文件生成和热更新支持
 */
import { vueAdapter } from '../adapters/vue'
import type { GenerateRoutesParams } from '../core'
import { generateHMRRoutes, generateRoutes } from '../core'

export interface GenerateVueRoutesParams {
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
 * 生成 Vue 路由文件（普通模式）
 */
export const generateVueRoutes = async ({
  pagesDir,
  resolvedPagesDir,
  projectRoot,
  routesPath,
  lazy,
  isTs,
  keepHome,
  keepRoot,
  configPattern
}: GenerateVueRoutesParams) => {
  const params: GenerateRoutesParams = {
    pagesDir,
    resolvedPagesDir,
    projectRoot,
    routesPath,
    lazy,
    isTs,
    keepHome,
    keepRoot,
    config: vueAdapter,
    configPattern
  }
  return generateRoutes(params)
}

/**
 * 生成 Vue 路由文件（HMR 热更新模式）
 */
export const generateVueRoutesHMR = ({
  pagesDir,
  routesPath,
  lazy,
  isTs,
  keepHome,
  keepRoot,
  configPattern
}: Omit<GenerateVueRoutesParams, 'resolvedPagesDir' | 'projectRoot'>) => {
  generateHMRRoutes({
    framework: 'vue',
    pagesDir,
    routesPath,
    lazy,
    isTs,
    keepHome,
    keepRoot,
    config: vueAdapter,
    configPattern
  })
}
