import fs from 'node:fs'
import {
  extractIdentifier,
  getRelativePath,
  getRelativeProjectPath,
  globMulti,
  normalizePathWithWindows,
  parsePattern,
  warn
} from '../utils'
import {
  generateComponentName,
  generateUniqueComponentName,
  getDefaultExportContent,
  hasDefaultExport
} from './helpers'
import {
  extractInlineRouteConfig,
  ROUTE_CONFIG_SHAPE_HINT
} from './inline-config'
import { migrateConfigFiles } from './migrate-config'
import { readFileWithCache } from '../utils/files'
import type { PageConfigBase } from './contracts'

export type { CachedRoute, ConfigImport, PageConfigBase } from './contracts'

import {
  addConfigImport,
  clearConfigFileCache,
  forEachFileIncremental,
  makeComponentKey,
  removeComponentFromCache,
  restoreComponentFromCache,
  restoreConfigFromCache,
  restoreInlineConfigFromCache,
  type SharedScanContext
} from './scanner-context'

export type { SharedScanContext } from './scanner-context'
// 兼容既有从 `core/scanner` 取用缓存/import 工具的调用方与测试
export {
  addConfigImport,
  makeComponentKey,
  restoreComponentFromCache,
  restoreConfigFromCache,
  restoreInlineConfigFromCache
}
import {
  migrateLegacyLayoutFiles,
  warnLegacyLayoutFiles,
  warnStandaloneConfigFiles
} from './scanner-migration'
import {
  applyInlineConfig,
  loadImportedConfigModule,
  type ComponentScanPayload
} from './scanner-config-inline'
import { registerConfigContent } from './scanner-config-extract'
import { validateConfigFields } from './scanner-config-validate'

export {
  formatFunction,
  replaceVariableReferences
} from './scanner-config-extract'

/**
 * 单次目录遍历，同时收集组件和配置文件。
 */
export async function scanAllFiles(
  componentPattern: string,
  configPattern: string,
  pageDir: string,
  filterComponentFiles: ((files: string[]) => string[]) | undefined,
  shouldCheckDefaultExport: boolean,
  ctx: SharedScanContext
): Promise<{
  pagesComponent: Record<string, string>
  pagesConfig: Record<string, PageConfigBase>
}> {
  const componentExts = parsePattern(componentPattern).extensions
  const configExts = parsePattern(configPattern).extensions

  // 单次遍历同时收集
  // 注意：configFiles 必须在 componentFiles 之前检查，因为 .config.tsx 的扩展名
  // 与组件扩展名 .tsx 重叠，globMulti 仅将文件归入首个匹配的组
  let { configFiles, componentFiles } = await globMulti(pageDir, {
    configFiles: configExts,
    componentFiles: componentExts
  })

  // 迁移旧布局名：必须先于组件过滤与配置配对，否则后续步骤仍引用旧路径
  if (ctx.migrateConfig) {
    const renamed = await migrateLegacyLayoutFiles(
      ctx,
      pageDir,
      [...configFiles, ...componentFiles],
      ctx.migrateConfig.dryRun
    )
    if (renamed > 0) {
      // 重命名后重新 glob，直接拿到新路径（比手工映射更不容易漏）
      const rescanned = await globMulti(pageDir, {
        configFiles: configExts,
        componentFiles: componentExts
      })
      configFiles = rescanned.configFiles
      componentFiles = rescanned.componentFiles
    }
  }

  // 旧布局名弃用提示（迁移后不应再有旧名；dry-run 会保留旧名并继续提示）
  warnLegacyLayoutFiles(ctx, [...componentFiles, ...configFiles])

  // 对组件文件应用用户自定义过滤或 hasDefaultExport 预检
  let filteredComponentFiles = componentFiles
  if (filterComponentFiles) {
    filteredComponentFiles = filterComponentFiles(filteredComponentFiles)
  } else if (shouldCheckDefaultExport) {
    const checks = await Promise.all(
      filteredComponentFiles.map(hasDefaultExport)
    )
    filteredComponentFiles = filteredComponentFiles.filter((_, i) => checks[i])
  }

  // 自动迁移：必须在组件扫描之前完成，迁移后的页面要在本轮重新读取。
  // 已迁移的文件从 configFiles 中移除，避免后续按配置文件再次解析。
  let usableConfigFiles = configFiles
  if (ctx.migrateConfig && ctx.routeConfigName) {
    const migration = await migrateConfigFiles({
      ctx,
      pagesDir: pageDir,
      configFiles,
      componentFiles: filteredComponentFiles,
      componentExts: componentExts.map(ext =>
        ext.startsWith('.') ? ext : `.${ext}`
      )
    })
    usableConfigFiles = migration.remainingConfigFiles
    for (const configFile of migration.removedConfigFiles) {
      ctx.fileModTimes.delete(configFile)
      clearConfigFileCache(
        ctx,
        getRelativeProjectPath(configFile, ctx.projectRoot)
      )
    }
  }

  // 独立配置文件的一次性提示：本轮已被迁移删除的文件不再提示
  warnStandaloneConfigFiles(ctx, usableConfigFiles)

  // 处理组件文件
  const pagesComponent: Record<string, string> = {}
  // 内联配置与独立配置文件写入同一张表：内联用页面文件自身路径作 key，
  // 纯 `*.config.*` 模式下这张表不会出现页面路径，行为与之前一致
  const pagesConfig: Record<string, PageConfigBase> = {}
  const identifier = ctx.identifier ?? extractIdentifier(configPattern)

  await forEachFileIncremental<ComponentScanPayload | undefined>(
    ctx,
    filteredComponentFiles,
    {
      // 配置文件不参与组件收集（.config.tsx 与组件扩展名重叠，交给 configFiles 组）
      skip: filePath => filePath.includes(identifier),
      restoreFromCache: filePath => {
        restoreComponentFromCache(ctx, filePath, pagesComponent)
        // 未变更的页面上一次已提取过内联配置：直接复用，避免多读一次文件
        if (ctx.routeConfigName) {
          restoreInlineConfigFromCache(ctx, filePath, pagesConfig)
        }
      },
      load: async filePath => {
        const mtime = (await fs.promises.stat(filePath)).mtime.getTime()
        if (!ctx.routeConfigName) {
          // 开关关闭时不读内容：与没有内联配置功能时保持一致的 I/O 行为
          return { mtime, payload: undefined }
        }
        const source = await readFileWithCache(filePath)
        const extraction = extractInlineRouteConfig(
          source,
          ctx.routeConfigName,
          filePath.endsWith('.vue')
        )
        // 独立模块写法：在并行加载阶段就把模块读出来，串行 apply 保持同步
        const module =
          extraction.status === 'imported'
            ? await loadImportedConfigModule(ctx, filePath, extraction.binding)
            : undefined
        return { mtime, payload: { source, extraction, module } }
      },
      apply: (filePath, payload) => {
        const relativeProjectPath = getRelativeProjectPath(
          filePath,
          ctx.projectRoot
        )
        const normalizedPath = ctx.normalizeIndexPath(
          relativeProjectPath,
          ctx.isTs
        )
        const relativeTargetPath = normalizePathWithWindows(
          getRelativePath(ctx.targetPath, filePath)
        )

        const baseComponentName = generateComponentName(relativeTargetPath)
        const componentName = generateUniqueComponentName(
          baseComponentName,
          ctx.componentNames
        )
        const key = makeComponentKey(ctx.componentKeyPrefix, relativeTargetPath)

        pagesComponent[`/${normalizedPath}`] = key
        ctx.cachedRoutes.set(key, {
          path: relativeTargetPath,
          componentName
        })

        if (ctx.routeConfigName && payload) {
          applyInlineConfig(
            ctx,
            filePath,
            relativeProjectPath,
            payload,
            pagesConfig
          )
        }
      }
    }
  )

  if (ctx.incremental && ctx.changedFiles) {
    const componentFileSet = new Set(filteredComponentFiles)
    const configFileSet = new Set(usableConfigFiles)
    for (const filePath of ctx.changedFiles) {
      if (!componentFileSet.has(filePath) && !configFileSet.has(filePath)) {
        ctx.fileModTimes.delete(filePath)
        const relativeProjectPath = getRelativeProjectPath(
          filePath,
          ctx.projectRoot
        )
        clearConfigFileCache(ctx, relativeProjectPath)
        // cachedRoutes 残留会让 importList 生成指向已删除文件的 import，
        // 导致虚拟模块 import-analysis 报 "Does the file exist?" 500 错误
        removeComponentFromCache(ctx, filePath)
      }
    }
  }

  // 处理配置文件
  await forEachFileIncremental<
    Awaited<ReturnType<typeof getDefaultExportContent>>
  >(ctx, usableConfigFiles, {
    restoreFromCache: filePath =>
      restoreConfigFromCache(ctx, filePath, pagesConfig),
    load: async filePath => ({
      mtime: (await fs.promises.stat(filePath)).mtime.getTime(),
      payload: await getDefaultExportContent(
        filePath,
        ctx.routeConfigName ?? undefined
      )
    }),
    apply: (filePath, parsed) => {
      const relativeProjectPath = getRelativeProjectPath(
        filePath,
        ctx.projectRoot
      )
      clearConfigFileCache(ctx, relativeProjectPath)
      if (!parsed) {
        warn(
          `${filePath} does not conform to configuration file requirements, skipping.`
        )
        return
      }

      const { value: content, imports, topLevelDefs, hasNamedExport } = parsed

      if (hasNamedExport) {
        warn(
          `${filePath} contains named exports, which is not allowed in config files. Skipping this config file.`
        )
        return
      }

      if (!content) {
        warn(
          `${filePath}: route config export is not a valid configuration object, skipping.\n` +
            `  ${ROUTE_CONFIG_SHAPE_HINT}`
        )
        return
      }

      // `*.config.*` 现无字段校验；直接 error 会让存量项目构建失败，故先 warn
      for (const problem of validateConfigFields(content, filePath)) {
        warn(problem)
      }

      registerConfigContent(
        ctx,
        filePath,
        relativeProjectPath,
        `/${relativeProjectPath}`,
        { value: content, imports, topLevelDefs },
        pagesConfig
      )
    }
  })

  return { pagesComponent, pagesConfig }
}
