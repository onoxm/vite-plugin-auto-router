/**
 * HMR 控制器
 * @description 封装 Vite 插件的 HMR 调度逻辑：文件过滤、防抖重建、重入保护。
 *              所有可变状态封闭在 createHmrController 闭包内，createPlugin 仅负责
 *              插件生命周期接入与参数构造，通过依赖注入接收生成函数与缓存失效函数。
 *              文件事件由 Vite 的 hotUpdate 钩子提供（覆盖 create/update/delete 三类事件）。
 */

import path from 'node:path'
import type { GenerateRoutesTemplateParams } from '../core/generate-routes-file'
import {
  extractConfigExtsFromPattern,
  HMR_DEBOUNCE_MS,
  HMR_IGNORE_PATTERNS,
  log,
  logError
} from '../utils'

const HMR_COMPONENT_EXTS: Record<'react' | 'vue', ReadonlyArray<string>> = {
  vue: ['.vue'],
  react: ['.tsx', '.jsx']
}

const isUnderDirectory = (filePath: string, baseDir: string): boolean => {
  const rel = path.relative(baseDir, filePath)
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
}

export interface HmrControllerOptions {
  framework: 'react' | 'vue'
  pagesDir: string
  configPattern: string
  logHmr: false | 'tree' | 'json'
  /** 惰性获取生成参数（configResolved 后才可用） */
  getResolvedParams: () => GenerateRoutesTemplateParams | null
  /** 注入生成函数，便于未来 mock 测试 */
  generate: (params: GenerateRoutesTemplateParams) => Promise<void>
  /** 注入缓存失效函数 */
  invalidateCache: (file: string) => void
}

export interface HmrController {
  /** 在 configResolved 时调用，解析 pagesDir/exts */
  resolvePaths(projectRoot: string): void
  /** 在 configureServer 返回的清理函数中调用，清理待执行的防抖任务 */
  teardown(): void
  /** 在 hotUpdate 钩子中调用，返回 true 表示已调度重建 */
  scheduleRebuild(filePath: string): boolean
}

export function createHmrController(opts: HmrControllerOptions): HmrController {
  const {
    framework,
    pagesDir,
    configPattern,
    logHmr,
    getResolvedParams,
    generate,
    invalidateCache
  } = opts

  let hmrTimer: ReturnType<typeof setTimeout> | null = null
  let resolvedPagesDir: string | null = null
  let componentExts: ReadonlyArray<string> | null = null
  let configExts: string[] | null = null
  let isGenerating = false
  let pendingChangedFiles: string[] | null = null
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
    const resolvedParams = getResolvedParams()
    if (!resolvedParams) return
    if (isGenerating) {
      pendingChangedFiles = [...(pendingChangedFiles ?? []), ...changedFiles]
      return
    }
    isGenerating = true
    try {
      await generate({ ...resolvedParams, incremental: true, changedFiles })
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

  const scheduleRebuild = (filePath: string): boolean => {
    if (!getResolvedParams()) return false
    if (!isRouteFile(filePath)) return false

    changedFilesSet.add(filePath)

    if (hmrTimer) clearTimeout(hmrTimer)
    hmrTimer = setTimeout(() => {
      hmrTimer = null
      const changedFiles = Array.from(changedFilesSet)
      changedFilesSet.clear()

      for (const file of changedFiles) {
        invalidateCache(file)
      }

      // json 模式不打印此提示，保证 HMR 重生成时 stdout 仍为纯 JSON
      if (logHmr === 'tree') {
        log('Route file changes detected, regenerating...')
      }

      runGeneration(changedFiles)
    }, HMR_DEBOUNCE_MS)
    return true
  }

  const resolvePaths = (projectRoot: string) => {
    resolvedPagesDir = path.resolve(projectRoot, pagesDir)
    componentExts = HMR_COMPONENT_EXTS[framework]
    configExts = extractConfigExtsFromPattern(configPattern)
  }

  const teardown = () => {
    if (hmrTimer) {
      clearTimeout(hmrTimer)
      hmrTimer = null
    }
    changedFilesSet.clear()
  }

  return { resolvePaths, teardown, scheduleRebuild }
}
