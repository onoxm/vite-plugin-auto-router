/**
 * Vite 插件创建函数
 * @description 提供创建插件的核心逻辑，支持框架配置
 */
import type { Plugin, ResolvedConfig } from 'vite'
import { generateRoutesTemplate } from '../core'
import { formatPagesDir } from '../utils'
import type { OnoVitePluginOptions } from './types'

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
      hmr,
      developmentHmr = true,
      productionHmr = false,
      configPattern = '/**/*.config.{js,ts}',
      onGenerated
    } = options || {}

    let config: ResolvedConfig
    let projectRoot: string

    return {
      name: 'ono-vite-plugin-auto-router',
      configResolved: async (resolvedConfig: ResolvedConfig) => {
        config = resolvedConfig
        projectRoot = config.root

        const formattedHmr =
          config.command === 'serve'
            ? hmr || developmentHmr
            : hmr || productionHmr

        generateRoutesTemplate(
          framework,
          formatPagesDir(pagesDir),
          projectRoot,
          routesFile,
          keepHome,
          keepRoot,
          lazy,
          formattedHmr,
          configPattern,
          onGenerated
        )
      }
    } satisfies Plugin
  }
}
