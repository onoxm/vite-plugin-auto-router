/**
 * HMR 控制器
 * @description 封装 Vite 插件的 HMR 调度逻辑：文件过滤、防抖重建、重入保护。
 *              所有可变状态封闭在 createHmrController 闭包内，createPlugin 仅负责
 *              插件生命周期接入与参数构造，通过依赖注入接收生成函数与缓存失效函数。
 *              文件事件由 Vite 的 hotUpdate 钩子提供（覆盖 create/update/delete 三类事件）。
 */

import path from 'node:path'
import { frameworkAdapters } from '../core/framework-adapters'
import type { GenerateRoutesTemplateParams } from '../core/generate-routes-file'
import {
  extractConfigExtsFromPattern,
  HMR_DEBOUNCE_MS,
  HMR_IGNORE_PATTERNS,
  log,
  logError
} from '../utils'

const isUnderDirectory = (filePath: string, baseDir: string): boolean => {
  const rel = path.relative(baseDir, filePath)
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
}

export interface HmrControllerOptions {
  framework: 'react' | 'vue'
  pagesDir: string
  configPattern: string
  /** 迁移独立指定的 glob；其扩展名变化也要触发重建 */
  migrateConfigPattern?: string
  /** 惰性获取生成参数（configResolved 后才可用） */
  getResolvedParams: () => GenerateRoutesTemplateParams | null
  /** 注入生成函数，便于未来 mock 测试（返回值由调用方忽略，故为 unknown） */
  generate: (params: GenerateRoutesTemplateParams) => Promise<unknown>
  /** 注入缓存失效函数 */
  invalidateCache: (file: string) => void
  /**
   * 是否为页面 import 的独立配置模块
   * @description 模块本身不在 pagesDir 里、也没有组件扩展名，但它的构建期字段
   *              参与了路由生成；变更时必须重建，且需要全量重扫才能刷新依赖页面
   */
  isRouteConfigModule?: (filePath: string) => boolean
}

export interface HmrController {
  /** 在 configResolved 时调用，解析 pagesDir/exts */
  resolvePaths(projectRoot: string): void
  /** 在 hotUpdate 钩子中调用，返回 true 表示已调度重建 */
  scheduleRebuild(filePath: string): boolean
}

export function createHmrController(opts: HmrControllerOptions): HmrController {
  const {
    framework,
    pagesDir,
    configPattern,
    migrateConfigPattern,
    getResolvedParams,
    generate,
    invalidateCache,
    isRouteConfigModule
  } = opts

  let hmrTimer: ReturnType<typeof setTimeout> | null = null
  let resolvedPagesDir: string | null = null
  let componentExts: ReadonlyArray<string> | null = null
  let configExts: string[] | null = null
  let isGenerating = false
  let pendingChangedFiles: string[] | null = null
  /** 当前防抖窗口里是否出现了独立配置模块变更（出现就必须全量重扫） */
  let pendingFullRebuild = false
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

  const runGeneration = async (
    changedFiles: string[],
    incremental: boolean
  ) => {
    const resolvedParams = getResolvedParams()
    if (!resolvedParams) return
    if (isGenerating) {
      pendingChangedFiles = [...(pendingChangedFiles ?? []), ...changedFiles]
      pendingFullRebuild = pendingFullRebuild || !incremental
      return
    }
    isGenerating = true
    try {
      await generate({
        ...resolvedParams,
        incremental,
        changedFiles: incremental ? changedFiles : []
      })
    } catch (err) {
      logError('Failed to regenerate routes:', err)
    } finally {
      isGenerating = false
      if (pendingChangedFiles) {
        const pending = pendingChangedFiles
        const full = pendingFullRebuild
        pendingChangedFiles = null
        pendingFullRebuild = false
        void runGeneration(pending, !full)
      }
    }
  }

  const scheduleRebuild = (filePath: string): boolean => {
    if (!getResolvedParams()) return false

    const isConfigModule = isRouteConfigModule?.(filePath) ?? false
    if (!isRouteFile(filePath) && !isConfigModule) return false
    if (isConfigModule) pendingFullRebuild = true

    changedFilesSet.add(filePath)

    if (hmrTimer) clearTimeout(hmrTimer)
    hmrTimer = setTimeout(() => {
      hmrTimer = null
      const changedFiles = Array.from(changedFilesSet)
      changedFilesSet.clear()

      for (const file of changedFiles) {
        invalidateCache(file)
      }

      log('Route file changes detected, regenerating...')

      // 独立配置模块不在页面扫描范围内：全量重扫才能让依赖页面重新读取模块
      const full = pendingFullRebuild
      pendingFullRebuild = false
      runGeneration(changedFiles, !full)
    }, HMR_DEBOUNCE_MS)
    return true
  }

  const resolvePaths = (projectRoot: string) => {
    resolvedPagesDir = path.resolve(projectRoot, pagesDir)
    // 组件扩展名从 adapter 取，避免与生成流程各维护一份导致「改一处漏一处」
    componentExts = Object.values(frameworkAdapters[framework].componentExts)
    configExts = [
      ...new Set([
        ...extractConfigExtsFromPattern(configPattern),
        ...(migrateConfigPattern
          ? extractConfigExtsFromPattern(migrateConfigPattern)
          : [])
      ])
    ]
  }

  return { resolvePaths, scheduleRebuild }
}
