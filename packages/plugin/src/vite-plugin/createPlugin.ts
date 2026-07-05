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
  extractConfigExtsFromPattern,
  formatPagesDir,
  HMR_DEBOUNCE_MS,
  HMR_IGNORE_PATTERNS,
  invalidateFileCache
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
    let hmrTimer: ReturnType<typeof setTimeout> | null = null
    let teardownWatchers: (() => void) | null = null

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

      if (teardownWatchers) teardownWatchers()

      const resolvedParams = generationParams
      const resolvedPagesDir = path.resolve(server.config.root, pagesDir)
      const componentExts = HMR_COMPONENT_EXTS[framework]
      const configExts = extractConfigExtsFromPattern(configPattern)

      const isRouteFile = (filePath: string): boolean => {
        if (!isUnderDirectory(filePath, resolvedPagesDir)) return false

        if (HMR_IGNORE_PATTERNS.some(pattern => pattern.test(filePath))) {
          return false
        }

        const ext = path.extname(filePath).toLowerCase()
        if (componentExts.includes(ext)) return true

        const lowerPath = filePath.toLowerCase()
        for (const configExt of configExts) {
          if (lowerPath.endsWith(configExt)) return true
        }
        return false
      }

      const changedFilesSet = new Set<string>()

      const scheduleRouteRebuild = (filePath: string) => {
        if (!isRouteFile(filePath)) return

        changedFilesSet.add(filePath)

        if (hmrTimer) clearTimeout(hmrTimer)
        hmrTimer = setTimeout(() => {
          hmrTimer = null
          const changedFiles = Array.from(changedFilesSet)
          changedFilesSet.clear()

          for (const file of changedFiles) {
            invalidateFileCache(file)
          }

          console.log(
            `[ono-auto-router] Route file changes detected, regenerating...`
          )

          generateRoutesTemplate({
            ...resolvedParams,
            incremental: true,
            changedFiles
          }).catch(error => {
            console.error(
              '[ono-auto-router] Failed to regenerate routes:',
              error
            )
          })
        }, HMR_DEBOUNCE_MS)
      }

      server.watcher.on('add', scheduleRouteRebuild)
      server.watcher.on('change', scheduleRouteRebuild)
      server.watcher.on('unlink', scheduleRouteRebuild)

      teardownWatchers = () => {
        server.watcher.off('add', scheduleRouteRebuild)
        server.watcher.off('change', scheduleRouteRebuild)
        server.watcher.off('unlink', scheduleRouteRebuild)
        if (hmrTimer) {
          clearTimeout(hmrTimer)
          hmrTimer = null
        }
      }
    }

    return {
      name: 'ono-vite-plugin-auto-router',
      configResolved(resolvedConfig: ResolvedConfig) {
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

        // 非阻塞：不 await 路由生成，让 Vite 继续启动流程
        // onGenerated 中可能存在的外部命令（如 npx oxfmt）会在后台执行
        // 捕获错误避免 Unhandled Promise Rejection
        generateRoutesTemplate(generationParams).catch(error => {
          console.error('[ono-auto-router] Failed to generate routes:', error)
        })
      },
      configureServer(server: ViteDevServer) {
        setupHmrWatcher(server)
        // 返回清理函数：Vite 会在 dev server 关闭时自动调用
        // 避免 chokidar 'close' 事件时机不稳定导致监听器堆积
        return () => {
          if (teardownWatchers) {
            teardownWatchers()
            teardownWatchers = null
          }
        }
      }
    } satisfies Plugin
  }
}
