/**
 * Vite 插件创建函数
 * @description 提供创建插件的核心逻辑，支持框架配置与 HMR 优化
 */
import path from 'node:path'
import type { Plugin, ResolvedConfig, ViteDevServer } from 'vite'
import {
  generateRoutesTemplate,
  type GenerateRoutesTemplateParams
} from '../core/generateRoutesTemplate'
import {
  DEFAULT_CONFIG_PATTERN,
  DEFAULT_HMR,
  DEFAULT_KEEP_HOME,
  DEFAULT_KEEP_ROOT,
  DEFAULT_LAZY,
  DEFAULT_PAGES_DIR,
  HMR_DEBOUNCE_MS,
  HMR_IGNORE_PATTERNS,
  formatPagesDir,
  hasDefaultExport
} from '../utils'
import type { OnoVitePluginOptionsBase } from './types'

const HMR_ALLOWED_EXTS: Record<'react' | 'vue', ReadonlyArray<string>> = {
  vue: ['.vue', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'],
  react: ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']
}

const isUnderDirectory = (filePath: string, baseDir: string): boolean => {
  const normalizedFile = path.resolve(filePath)
  const normalizedBase = path.resolve(baseDir)
  return normalizedFile.startsWith(normalizedBase + path.sep)
}

export function createVitePlugin(framework: 'react' | 'vue') {
  return function onoVitePluginAutoRoutes(options?: OnoVitePluginOptionsBase) {
    let generationParams: GenerateRoutesTemplateParams | null = null

    const {
      pagesDir = DEFAULT_PAGES_DIR,
      routesFile,
      keepHome = DEFAULT_KEEP_HOME,
      keepRoot = DEFAULT_KEEP_ROOT,
      lazy = DEFAULT_LAZY,
      hmr = DEFAULT_HMR,
      configPattern = DEFAULT_CONFIG_PATTERN,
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

      const scheduleRouteRebuild = (
        filePath: string,
        checkDefaultExport = true
      ) => {
        if (!isRouteFile(filePath)) return
        if (checkDefaultExport && !hasDefaultExport(filePath)) return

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
      server.watcher.on('unlink', filePath =>
        scheduleRouteRebuild(filePath, false)
      )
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
