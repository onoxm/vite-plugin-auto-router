/**
 * Vite 插件统一导出入口
 * @description 导出类型和创建函数，供外部使用
 */
export type { OnoVitePluginOptions, OnoVitePluginOptionsBase } from './types'
export { createVitePlugin } from './createPlugin'
export { clearRoutesCache } from '../core/routes-cache'
