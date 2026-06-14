/**
 * Vite 插件创建函数
 * @description 提供创建插件的核心逻辑，支持框架配置与 HMR 优化
 */
import path from 'node:path'
import type { Plugin, ResolvedConfig, ViteDevServer } from 'vite'
import { generateRoutesTemplate } from '../core/generateRoutesTemplate'
import { formatPagesDir } from '../utils'
import type { OnoVitePluginOptions } from './types'

/**
 * HMR 防抖延迟（毫秒）
 * @description 短时间内的连续文件变化会合并为一次路由重建
 */
const HMR_DEBOUNCE_MS = 200

/**
 * HMR 忽略的目录/路径模式
 * @description 匹配这些模式的文件变化会被直接忽略
 */
const HMR_IGNORE_PATTERNS: ReadonlyArray<RegExp> = [
  /node_modules/,
  /\.git/,
  /\.DS_Store$/,
  /~$/,
  /\.swp$/,
  /\.tmp$/,
  /Thumbs\.db$/
]

/**
 * HMR 允许的文件扩展名（按框架区分）
 */
const HMR_ALLOWED_EXTS: Record<'react' | 'vue', ReadonlyArray<string>> = {
  vue: ['.vue', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'],
  react: ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']
}

/**
 * 创建指定框架的 Vite 插件
 * @param framework - 框架类型（react 或 vue）
 * @returns 插件创建函数
 */
export function createVitePlugin(framework: 'react' | 'vue') {
  return function onoVitePluginAutoRoutes(options?: OnoVitePluginOptions) {
    /** 格式化后的页面目录相对路径 */
    let formattedPagesDir = ''
    /** 预计算的路由生成参数（configResolved 阶段生成后复用） */
    let generationParams: GenerateRoutesTemplateParams | null = null

    const {
      pagesDir = './src/pages',
      routesFile,
      keepHome = false,
      keepRoot = false,
      lazy = true,
      hmr = true,
      configPattern = '/**/*.config.{js,ts}',
      onGenerated
    } = options || {}

    type GenerateRoutesTemplateParams = Parameters<
      typeof generateRoutesTemplate
    >[0]

    /**
     * 设置 HMR 文件监听
     * @description 在 configureServer 阶段挂载，使用防抖 + 扩展名过滤减少不必要的重建
     */
    const setupHmrWatcher = (server: ViteDevServer) => {
      if (!hmr || !generationParams) return

      const resolvedPagesDir = path.resolve(server.config.root, pagesDir)
      const allowedExts = HMR_ALLOWED_EXTS[framework]

      /** HMR 防抖定时器 */
      let hmrTimer: ReturnType<typeof setTimeout> | null = null
      /** HMR 期间已变化的文件集合（用于日志输出） */
      const changedFiles = new Set<string>()

      /**
       * 判断文件是否属于路由相关文件
       */
      const isRouteFile = (filePath: string): boolean => {
        if (!filePath.startsWith(resolvedPagesDir)) return false

        if (HMR_IGNORE_PATTERNS.some(pattern => pattern.test(filePath))) {
          return false
        }

        const ext = path.extname(filePath).toLowerCase()
        return allowedExts.includes(ext)
      }

      /**
       * HMR 防抖触发：收集变化文件，合并为一次重建
       */
      const scheduleRouteRebuild = (filePath: string) => {
        if (!isRouteFile(filePath)) return

        changedFiles.add(filePath)

        if (hmrTimer) clearTimeout(hmrTimer)
        hmrTimer = setTimeout(() => {
          const count = changedFiles.size
          if (count > 1) {
            console.log(
              `[ono-auto-router] ${count} route files changed, regenerating...`
            )
          } else {
            console.log(`[ono-auto-router] Route file changed, regenerating...`)
          }
          changedFiles.clear()
          if (generationParams) {
            generateRoutesTemplate(generationParams)
          }
        }, HMR_DEBOUNCE_MS)
      }

      server.watcher.on('add', scheduleRouteRebuild)
      server.watcher.on('change', scheduleRouteRebuild)
      server.watcher.on('unlink', scheduleRouteRebuild)
    }

    return {
      name: 'ono-vite-plugin-auto-router',
      configResolved: async (resolvedConfig: ResolvedConfig) => {
        const projectRoot = resolvedConfig.root
        formattedPagesDir = formatPagesDir(pagesDir)

        /**
         * 预计算路由生成参数
         * @description 在 configResolved 阶段构建一次，后续 HMR 直接复用，避免每次触发都重新构造
         */
        generationParams = {
          framework,
          pagesDir: formattedPagesDir,
          projectRoot,
          routesFile,
          keepHome,
          keepRoot,
          lazy,
          configPattern,
          onGenerated
        }

        generateRoutesTemplate(generationParams)
      },
      configureServer: setupHmrWatcher
    } satisfies Plugin
  }
}
