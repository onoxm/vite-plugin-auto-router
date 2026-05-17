/**
 * React 插件入口
 * @description 提供专为 React 项目设计的自动路由插件入口
 */
import { createVitePlugin } from './vite-plugin'

export { type OnoVitePluginOptions } from './vite-plugin'

/**
 * 创建 React 自动路由 Vite 插件
 * @param options - 插件配置选项（不需要指定 framework）
 * @returns Vite 插件对象
 */
export default function onoVitePluginAutoRoutesReact(
  options?: Parameters<ReturnType<typeof createVitePlugin>>[0]
) {
  const pluginFn = createVitePlugin('react')
  return pluginFn(options)
}
