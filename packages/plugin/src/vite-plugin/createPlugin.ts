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
import { clearRoutesCache } from '../core/routes-cache'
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
  invalidateFileCache,
  log,
  logError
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
    let resolvedPagesDir: string | null = null
    let componentExts: ReadonlyArray<string> | null = null
    let configExts: string[] | null = null
    let resolvedParams: GenerateRoutesTemplateParams | null = null
    let isGenerating = false
    let pendingChangedFiles: string[] | null = null

    const {
      pagesDir = DEFAULT_PAGES_DIR,
      routesFile,
      keepHome = DEFAULT_KEEP_HOME,
      keepRoot = DEFAULT_KEEP_ROOT,
      lazy = DEFAULT_LAZY,
      hmr = DEFAULT_HMR,
      hmrDebounceMs = HMR_DEBOUNCE_MS,
      configPattern = DEFAULT_CONFIG_PATTERN,
      onGenerated,
      log: logHmr = false
    } = options || {}

    const changedFilesSet = new Set<string>()

    const isRouteFile = (filePath: string): boolean => {
      if (!resolvedPagesDir) return false

      const underPages = isUnderDirectory(filePath, resolvedPagesDir)
      if (!underPages) return false

      if (HMR_IGNORE_PATTERNS.some(pattern => pattern.test(filePath)))
        return false

      const ext = path.extname(filePath).toLowerCase()
      if (componentExts && componentExts.includes(ext)) return true

      const lowerPath = filePath.toLowerCase()
      if (configExts) {
        for (const configExt of configExts) {
          if (lowerPath.endsWith(configExt)) return true
        }
      }
      return false
    }

    const runGeneration = async (changedFiles: string[]) => {
      if (!resolvedParams) return
      if (isGenerating) {
        pendingChangedFiles = [...(pendingChangedFiles ?? []), ...changedFiles]
        return
      }
      isGenerating = true
      try {
        await generateRoutesTemplate({
          ...resolvedParams,
          incremental: true,
          changedFiles
        })
      } catch (err) {
        logError('Failed to regenerate routes:', err)
      } finally {
        isGenerating = false
        if (pendingChangedFiles) {
          const pending = pendingChangedFiles
          pendingChangedFiles = null
          void runGeneration(pending)
        }
      }
    }

    const scheduleRouteRebuild = (filePath: string): boolean => {
      if (!hmr || !generationParams) return false
      if (!isRouteFile(filePath)) return false

      changedFilesSet.add(filePath)

      if (hmrTimer) clearTimeout(hmrTimer)
      hmrTimer = setTimeout(() => {
        hmrTimer = null
        const changedFiles = Array.from(changedFilesSet)
        changedFilesSet.clear()

        for (const file of changedFiles) {
          invalidateFileCache(file)
        }

        if (logHmr) {
          log('Route file changes detected, regenerating...')
        }

        runGeneration(changedFiles)
      }, hmrDebounceMs)
      return true
    }

    const setupHmrWatcher = (server: ViteDevServer) => {
      if (!hmr || !generationParams) return

      if (teardownWatchers) teardownWatchers()

      resolvedParams = generationParams
      resolvedPagesDir = path.resolve(server.config.root, pagesDir)
      componentExts = HMR_COMPONENT_EXTS[framework]
      configExts = extractConfigExtsFromPattern(configPattern)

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
          onGenerated,
          log: logHmr
        }

        generateRoutesTemplate(generationParams).catch(err => {
          logError('Failed to generate routes:', err)
        })
      },
      configureServer(server: ViteDevServer) {
        setupHmrWatcher(server)
        return () => {
          if (teardownWatchers) {
            teardownWatchers()
            teardownWatchers = null
          }
          if (generationParams) {
            clearRoutesCache(generationParams.projectRoot)
          }
        }
      },
      handleHotUpdate(ctx) {
        if (scheduleRouteRebuild(ctx.file)) return []
      }
    } satisfies Plugin
  }
}
