/**
 * Vue 路由生成器
 * @description 提供 Vue 项目的路由文件生成和热更新支持
 */
import { generateHMRRoutes, generateRoutes } from '../core'
import { vueAdapter } from '../adapters/vue'

/**
 * 生成 Vue 路由文件（普通模式）
 * @param pagesDir - 页面目录
 * @param resolvedPagesDir - 解析后的页面目录
 * @param projectRoot - 项目根目录
 * @param routesDir - 路由文件目录
 * @param lazy - 是否使用懒加载
 * @param useTs - 是否使用 TypeScript
 * @param keepHome - 是否保留 home 路由
 * @param keepRoot - 是否保留 root 路由
 */
export const generateVueRoutes = async (
  pagesDir: string,
  resolvedPagesDir: string,
  projectRoot: string,
  routesDir: string,
  lazy: boolean,
  useTs: boolean,
  keepHome: boolean,
  keepRoot: boolean,
  configPattern: string
) => {
  return generateRoutes(
    pagesDir,
    resolvedPagesDir,
    projectRoot,
    routesDir,
    lazy,
    useTs,
    keepHome,
    keepRoot,
    vueAdapter,
    configPattern
  )
}

/**
 * 生成 Vue 路由文件（HMR 热更新模式）
 * @param pagesDir - 页面目录
 * @param projectRoot - 项目根目录
 * @param routesPath - 路由文件路径
 * @param lazy - 是否使用懒加载
 * @param useTs - 是否使用 TypeScript
 * @param keepHome - 是否保留 home 路由
 * @param keepRoot - 是否保留 root 路由
 */
export const generateVueRoutesHMR = (
  pagesDir: string,
  projectRoot: string,
  routesPath: string,
  lazy: boolean,
  useTs: boolean,
  keepHome: boolean,
  keepRoot: boolean,
  configPattern: string
) => {
  generateHMRRoutes({
    framework: 'vue',
    pagesDir,
    projectRoot,
    routesPath,
    lazy,
    useTs,
    keepHome,
    keepRoot,
    configPattern
  })
}
