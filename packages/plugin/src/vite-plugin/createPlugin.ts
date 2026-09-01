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

/**
 * 判断导入 id 是否指向虚拟路由文件路径
 * @description 兼容三种差异来源：
 *              1. 分隔符差异（Windows 反斜杠）
 *              2. 非 ASCII 路径被 URL 编码（如中文目录名）
 *              3. Windows 盘符大小写差异（D:/ 与 d:/）
 */
const isSameFilePath = (id: string, resolvedPath: string): boolean => {
  let normalized = normalizePath(id)
  if (normalized === resolvedPath) return true
  try {
    normalized = normalizePath(decodeURIComponent(normalized))
  } catch {
    // 保留原始值进行比较
  }
  if (normalized === resolvedPath) return true
  return (
    process.platform === 'win32' &&
    normalized.toLowerCase() === resolvedPath.toLowerCase()
  )
}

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
      config() {
        if (!virtualModule) return
        // 依赖扫描器（rolldown scan）只调用插件容器的 resolveId，不调用 load，
        // 虚拟模块映射到的磁盘路径不存在会导致扫描失败（UNLOADABLE_DEPENDENCY）。
        // 按虚拟模块插件的惯例将虚拟 id 排除出依赖预构建扫描。
        return {
          optimizeDeps: {
            exclude: [virtualId]
          }
        }
      },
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
        if (!virtualModule || !resolvedRoutesPath) return
        if (id === virtualId) {
          return resolvedRoutesPath
        }
        // plugin-react 的 Fast Refresh 会向包含 JSX 的模块注入对自身绝对路径的
        // 自导入（__vite_react_currentExports）。虚拟模块在磁盘上没有对应文件，
        // 必须在这里接住自引用，否则 import-analysis 解析时报 "Does the file exist?"。
        // id 可能携带查询参数（?v=xxx / ?import），也可能被 URL 编码（中文目录名），
        // 先剥离 query 再做归一化比较，命中后把 query 拼回去。
        const [cleanId, query] = id.split('?')
        if (isSameFilePath(cleanId, resolvedRoutesPath)) {
          return query ? `${resolvedRoutesPath}?${query}` : resolvedRoutesPath
        }
      },
      load(id) {
        if (virtualModule && resolvedRoutesPath) {
          // 与 resolveId 对齐：剥离 query 后再比较，
          // 保证 resolveId 返回的带 query id 也能命中虚拟代码
          const cleanId = id.split('?')[0]
          if (cleanId === resolvedRoutesPath) {
            return virtualCode ?? '// routes not ready yet'
          }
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
