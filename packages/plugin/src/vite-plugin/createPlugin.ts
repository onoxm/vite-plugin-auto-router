/**
 * Vite 插件创建函数
 * @description 提供创建插件的核心逻辑：插件生命周期接入与生成参数构造。
 *              HMR 调度逻辑（文件过滤、防抖重建、watcher 生命周期）在 ./hmr-controller.ts 中。
 */
import { normalizePath, type Plugin, type ResolvedConfig } from 'vite'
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
  formatRoutesFile,
  HMR_DEBOUNCE_MS,
  invalidateFileCache,
  logError,
  setLoggerOptions,
  useTs,
  warn
} from '../utils'
import { ensureVirtualModuleTypes } from './ensure-virtual-types'
import { createHmrController } from './hmr-controller'
import type { OnoVitePluginOptionsBase } from './types'

export function createVitePlugin(framework: 'react' | 'vue') {
  return function onoVitePluginAutoRoutes(options?: OnoVitePluginOptionsBase) {
    let generationParams: GenerateRoutesTemplateParams | null = null
    let virtualCode: string | null = null
    let resolvedRoutesPath: string | null = null
    let devServer: any = null
    let isHmrUpdating = false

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
      dryRun = false,
      virtualModule = false
    } = options || {}

    const virtualId = `virtual:onoxm-auto-router/${framework}`

    const userOpts = options || {}
    if (virtualModule) {
      if (userOpts.routesFile)
        warn('routesFile is ignored when virtualModule is enabled')
      if (userOpts.onGenerated)
        warn('onGenerated is ignored when virtualModule is enabled')
      if (userOpts.hmrDebounceMs !== undefined)
        warn('hmrDebounceMs is ignored when virtualModule is enabled')
    }

    const effectiveHmrDebounceMs = virtualModule
      ? HMR_DEBOUNCE_MS
      : hmrDebounceMs

    const controller = createHmrController({
      framework,
      pagesDir,
      configPattern,
      hmr,
      hmrDebounceMs: effectiveHmrDebounceMs,
      logHmr: logHmr || (dryRun && 'tree'),
      getResolvedParams: () => generationParams,
      generate: generateRoutesTemplate,
      invalidateCache: invalidateFileCache,
      virtualModule
    })

    return {
      name: 'onoxm-vite-plugin-auto-router',
      configResolved(resolvedConfig: ResolvedConfig) {
        const projectRoot = resolvedConfig.root
        const formattedPagesDir = formatPagesDir(pagesDir)

        setLoggerOptions({ verbose: logHmr === 'tree' || dryRun })

        const isTs = useTs(projectRoot)
        resolvedRoutesPath = normalizePath(
          formatRoutesFile(framework, projectRoot, routesFile, isTs)
        )

        // 虚拟模块模式 + TS 项目：自动注入 vite-env.d.ts 类型声明，
        // 让 `import { routes } from 'virtual:onoxm-auto-router/react'` 等命名导入通过 TS 检查
        if (virtualModule && isTs) {
          ensureVirtualModuleTypes(projectRoot)
        }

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
          log: logHmr || (dryRun && 'tree'),
          virtualModule,
          onCodeGenerated: (code: string) => {
            virtualCode = code
            // 虚拟模块模式下，HMR 更新完成后触发模块重载
            if (
              virtualModule &&
              isHmrUpdating &&
              devServer &&
              resolvedRoutesPath
            ) {
              isHmrUpdating = false
              const mod =
                devServer.moduleGraph.getModuleById(resolvedRoutesPath)
              if (mod) {
                devServer.reloadModule(mod)
              }
            }
          }
        }

        controller.resolvePaths(projectRoot)

        if (!virtualModule) {
          generateRoutesTemplate(generationParams).catch(err => {
            logError('Failed to generate routes:', err)
          })
        }
      },
      async buildStart() {
        if (virtualModule && generationParams) {
          await generateRoutesTemplate(generationParams).catch(err => {
            logError('Failed to generate routes:', err)
          })
        }
      },
      resolveId(id) {
        if (virtualModule && id === virtualId && resolvedRoutesPath) {
          return resolvedRoutesPath
        }
      },
      load(id) {
        if (virtualModule && resolvedRoutesPath && id === resolvedRoutesPath) {
          return virtualCode ?? '// routes not ready yet'
        }
      },
      configureServer(server) {
        devServer = server
        // virtualModule 为 true 时不再通过 controller.setup 启动 watcher，
        // 改为使用 handleHotUpdate 实现 HMR
        if (!virtualModule) {
          controller.setup(server)
          warn(
            `virtualModule is not enabled. 
File-writing mode is deprecated and will be removed in v0.10.0.
Please set virtualModule: true and remove deprecated options (routesFile, hmr, dryRun, etc.).
See: https://www.npmjs.com/package/@onoxm/vite-plugin-auto-router`
          )
        }
        return () => {
          if (!virtualModule) {
            controller.teardown()
          }
          devServer = null
          if (generationParams) {
            clearRoutesCache(generationParams.projectRoot)
          }
          clearFileCache()
        }
      },
      handleHotUpdate(ctx) {
        if (virtualModule) {
          // 虚拟模块模式：通过 handleHotUpdate 实现 HMR
          if (controller.scheduleRebuild(ctx.file)) {
            isHmrUpdating = true
            return []
          }
        } else {
          // 非虚拟模块模式：保持原有逻辑不变
          if (controller.scheduleRebuild(ctx.file)) return []
        }
      }
    } satisfies Plugin
  }
}
