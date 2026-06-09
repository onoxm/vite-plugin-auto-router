/**
 * Vite 插件创建函数
 * @description 提供创建插件的核心逻辑，支持框架配置
 */
import type { Plugin, ResolvedConfig } from 'vite'
import { generateRoutesTemplate } from '../core'
import { formatPagesDir } from '../utils'
import type { HMRConfigObject, OnoVitePluginOptions } from './types'

/**
 * 解析 HMR 配置
 */
function resolveHmrConfig(
  hmr: boolean | HMRConfigObject | undefined,
  command: 'serve' | 'build'
): boolean {
  if (typeof hmr === 'boolean') {
    return hmr
  }
  if (typeof hmr === 'object' && hmr !== null) {
    if (command === 'serve') {
      return hmr.development ?? true
    }
    return hmr.production ?? false
  }
  if (command === 'serve') {
    return true
  }
  return false
}

/**
 * 创建指定框架的 Vite 插件
 * @param framework - 框架类型（react 或 vue）
 * @returns 插件创建函数
 */
export function createVitePlugin(framework: 'react' | 'vue') {
  return function onoVitePluginAutoRoutes(options?: OnoVitePluginOptions) {
    const {
      pagesDir = './src/pages',
      routesFile,
      keepHome = false,
      keepRoot = false,
      lazy = true,
      hmr = { development: true, production: false },
      configPattern = '/**/*.config.{js,ts}',
      onGenerated
    } = options || {}

    return {
      name: 'ono-vite-plugin-auto-router',
      configResolved: async (resolvedConfig: ResolvedConfig) => {
        const projectRoot = resolvedConfig.root

        const formattedHmr = resolveHmrConfig(hmr, resolvedConfig.command)

        generateRoutesTemplate({
          framework,
          pagesDir: formatPagesDir(pagesDir),
          projectRoot,
          routesFile,
          keepHome,
          keepRoot,
          lazy,
          hmr: formattedHmr,
          configPattern,
          onGenerated
        })
      }
    } satisfies Plugin
  }
}
