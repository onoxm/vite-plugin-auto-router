/**
 * Vite 插件创建函数
 * @description 提供创建插件的核心逻辑：插件生命周期接入与生成参数构造。
 *              HMR 调度逻辑（文件过滤、防抖重建、watcher 生命周期）在 ./hmr-controller.ts 中。
 */
import type { Plugin, ResolvedConfig } from 'vite'
import {
  generateRoutesTemplate,
  type GenerateRoutesTemplateParams
} from '../core/generate-routes-file'
import { clearRoutesCache } from '../core/routes-cache'
import {
  clearFileCache,
  DEFAULT_CONFIG_PATTERN,
  DEFAULT_HMR,
  DEFAULT_KEEP_HOME,
  DEFAULT_KEEP_ROOT,
  DEFAULT_LAZY,
  DEFAULT_PAGES_DIR,
  formatPagesDir,
  HMR_DEBOUNCE_MS,
  invalidateFileCache,
  logError,
  setLoggerOptions
} from '../utils'
import { createHmrController } from './hmr-controller'
import type { OnoVitePluginOptionsBase } from './types'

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
      hmrDebounceMs = HMR_DEBOUNCE_MS,
      configPattern = DEFAULT_CONFIG_PATTERN,
      onGenerated,
      log: logHmr = false,
      dryRun = false
    } = options || {}

    const controller = createHmrController({
      framework,
      pagesDir,
      configPattern,
      hmr,
      hmrDebounceMs,
      logHmr,
      getResolvedParams: () => generationParams,
      generate: generateRoutesTemplate,
      invalidateCache: invalidateFileCache
    })

    return {
      name: 'ono-vite-plugin-auto-router',
      configResolved(resolvedConfig: ResolvedConfig) {
        const projectRoot = resolvedConfig.root
        const formattedPagesDir = formatPagesDir(pagesDir)

        setLoggerOptions({ verbose: logHmr })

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
          log: logHmr,
          dryRun
        }

        controller.resolvePaths(projectRoot)

        generateRoutesTemplate(generationParams).catch(err => {
          logError('Failed to generate routes:', err)
        })
      },
      configureServer(server) {
        controller.setup(server)
        return () => {
          controller.teardown()
          if (generationParams) {
            clearRoutesCache(generationParams.projectRoot)
          }
          clearFileCache()
        }
      },
      handleHotUpdate(ctx) {
        if (controller.scheduleRebuild(ctx.file)) return []
      }
    } satisfies Plugin
  }
}
