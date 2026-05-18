/**
 * Vite 插件配置选项类型
 * @description 定义自动路由插件的可配置项
 */

/**
 * Vite 插件配置选项
 */
export interface OnoVitePluginOptions {
  framework?: 'react' | 'vue'
  pagesDir?: string
  routesFile?: string
  keepHome?: boolean
  keepRoot?: boolean
  lazy?: boolean
  hmr?: boolean
  developmentHmr?: boolean
  productionHmr?: boolean
  configPattern?: string
  onGenerated?: (filePaths: string[]) => Promise<void> | void
}
