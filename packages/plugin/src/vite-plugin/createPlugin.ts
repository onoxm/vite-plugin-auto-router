/**
 * Vite 插件创建函数
 * @description 提供创建插件的核心逻辑，支持框架配置与 HMR 优化
 */
import path from 'node:path'
import type { Plugin, ResolvedConfig, ViteDevServer } from 'vite'
import { generateRoutesTemplate } from '../core/generateRoutesTemplate'
import { formatPagesDir } from '../utils'
import type { OnoVitePluginOptions } from './types'

type GenerateRoutesTemplateParams = Parameters<typeof generateRoutesTemplate>[0]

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
 * 判断 filePath 是否在 baseDir 目录下（精确匹配路径分段）
 */
const isUnderDirectory = (filePath: string, baseDir: string): boolean => {
  const relative = path.relative(baseDir, filePath)
  return relative.length > 0 && !relative.startsWith('..')
}

/**
 * 创建指定框架的 Vite 插件
 * @param framework - 框架类型（react 或 vue）
 * @returns 插件创建函数
 */
export function createVitePlugin(framework: 'react' | 'vue') {
  return function onoVitePluginAutoRoutes(options?: OnoVitePluginOptions) {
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

    /**
     * 设置 HMR 文件监听
     * @description 在 configureServer 阶段挂载，使用防抖 + 扩展名过滤减少不必要的重建
     */
    const setupHmrWatcher = (server: ViteDevServer) => {
      if (!hmr || !generationParams) return

      const resolvedParams = generationParams
      const resolvedPagesDir = path.resolve(server.config.root, pagesDir)
      const allowedExts = HMR_ALLOWED_EXTS[framework]

      let hmrTimer: ReturnType<typeof setTimeout> | null = null
      const changedFiles = new Set<string>()

      const isRouteFile = (filePath: string): boolean => {
        if (!isUnderDirectory(filePath, resolvedPagesDir)) return false

        if (HMR_IGNORE_PATTERNS.some(pattern => pattern.test(filePath))) {
          return false
        }

        const ext = path.extname(filePath).toLowerCase()
        return allowedExts.includes(ext)
      }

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
          void generateRoutesTemplate({ ...resolvedParams, action: 'update' })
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
        const formattedPagesDir = formatPagesDir(pagesDir)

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

        await generateRoutesTemplate(generationParams)
      },
      configureServer: setupHmrWatcher
    } satisfies Plugin
  }
}
