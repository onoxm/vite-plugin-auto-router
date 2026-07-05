/**
 * Vite 插件入口
 * @description 提供统一的自动路由插件入口，支持 React 和 Vue
 */
import type { OnoVitePluginOptions } from './vite-plugin'
import { createVitePlugin } from './vite-plugin'

export { clearRoutesCache, type OnoVitePluginOptions } from './vite-plugin'

/**
 * 创建自动路由 Vite 插件（通用入口）
 * @param options - 插件配置选项
 * @returns Vite 插件对象
 */
export default function onoVitePluginAutoRoutes(
  options?: OnoVitePluginOptions
) {
  const { framework = 'react', ...restOptions } = options || {}
  return createVitePlugin(framework)(restOptions)
}
