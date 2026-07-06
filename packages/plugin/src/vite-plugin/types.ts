/**
 * Vite 插件配置选项类型
 * @description 定义自动路由插件的可配置项
 */

/**
 * 通用配置选项（不含 framework，用于框架特定入口）
 */
export interface OnoVitePluginOptionsBase {
  pagesDir?: string
  routesFile?: string
  keepHome?: boolean
  keepRoot?: boolean
  lazy?: boolean
  hmr?: boolean
  hmrDebounceMs?: number
  configPattern?: string
  onGenerated?: (filePaths: string[]) => Promise<void> | void
  log?: boolean
  /** 预览模式：true 表示只输出路由结构到控制台，不写入文件 */
  dryRun?: boolean
}

/**
 * Vite 插件配置选项（含 framework，用于通用入口）
 */
export interface OnoVitePluginOptions extends OnoVitePluginOptionsBase {
  framework?: 'react' | 'vue'
}
