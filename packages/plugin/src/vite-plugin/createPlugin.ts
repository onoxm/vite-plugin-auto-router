/**
 * Vite 插件创建函数
 * @description 提供创建插件的核心逻辑，支持框架配置与 HMR 优化
 */
import path from 'node:path'
import type { Plugin, ResolvedConfig, ViteDevServer } from 'vite'
import {
  generateRoutesTemplate,
  type GenerateRoutesTemplateParams
} from '../core/generate-routes-file'
import {
  DEFAULT_CONFIG_PATTERN,
  DEFAULT_HMR,
  DEFAULT_KEEP_HOME,
  DEFAULT_KEEP_ROOT,
  DEFAULT_LAZY,
  DEFAULT_PAGES_DIR,
  HMR_DEBOUNCE_MS,
  HMR_IGNORE_PATTERNS,
  extractConfigExtsFromPattern,
  formatPagesDir
} from '../utils'
import type { OnoVitePluginOptionsBase } from './types'

const HMR_COMPONENT_EXTS: Record<'react' | 'vue', ReadonlyArray<string>> = {
  vue: ['.vue'],
  react: ['.tsx', '.jsx']
}

export const isUnderDirectory = (
  filePath: string,
  baseDir: string
): boolean => {
  const rel = path.relative(baseDir, filePath)
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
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
     *              只监听页面组件文件（.vue/.tsx/.jsx）和配置文件（由 configPattern 决定）
     */
    const setupHmrWatcher = (server: ViteDevServer) => {
      if (!hmr || !generationParams) return

      const resolvedParams = generationParams
      const resolvedPagesDir = path.resolve(server.config.root, pagesDir)
      const componentExts = HMR_COMPONENT_EXTS[framework]
      const configExts = extractConfigExtsFromPattern(configPattern)

      let hmrTimer: ReturnType<typeof setTimeout> | null = null
      const changedFiles = new Set<string>()

      const isRouteFile = (filePath: string): boolean => {
        if (!isUnderDirectory(filePath, resolvedPagesDir)) return false

        if (HMR_IGNORE_PATTERNS.some(pattern => pattern.test(filePath))) {
          return false
        }

        const ext = path.extname(filePath).toLowerCase()
        // 优先匹配组件扩展名（更快）
        if (componentExts.includes(ext)) return true

        // 配置文件可能是多段扩展名（如 .config.ts），需要用 endsWith 精确匹配
        const lowerPath = filePath.toLowerCase()
        for (const configExt of configExts) {
          if (lowerPath.endsWith(configExt)) return true
        }
        return false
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

        // 改为非阻塞：不 await 路由生成，让 Vite 继续启动流程
        // onGenerated 中可能存在的外部命令（如 npx oxfmt）会在后台执行
        // 捕获错误避免 Unhandled Promise Rejection
        void generateRoutesTemplate(generationParams).catch(error => {
          console.error('[ono-auto-router] Failed to generate routes:', error)
        })
      },
      configureServer: setupHmrWatcher
    } satisfies Plugin
  }
}
