/**
 * 扫描阶段的迁移与弃用提示
 * @description 只处理文件名/配置形态的兼容转换与一次性提示，不参与路由内容解析。
 */

import fs from 'node:fs'
import path from 'node:path'
import {
  getRelativeProjectPath,
  info,
  invalidateFileCache,
  warn
} from '../utils'
import { isLegacyLayoutFileName } from './route-paths'
import {
  clearConfigFileCache,
  removeComponentFromCache,
  type SharedScanContext
} from './scanner-context'

/**
 * 旧布局名 `__layout__` 的弃用告警
 * @description 每个文件只提示一次（watch / HMR 会反复触发扫描）。
 *              重命名建议保留原有后缀，如 `__layout__.config.ts` → `+layout.config.ts`
 */
export function warnLegacyLayoutFiles(
  ctx: SharedScanContext,
  files: readonly string[]
): void {
  const warned = (ctx.warnedLegacyLayoutFiles ??= new Set<string>())
  for (const filePath of files) {
    const fileName = path.basename(filePath)
    if (!isLegacyLayoutFileName(fileName) || warned.has(filePath)) continue
    warned.add(filePath)
    warn(
      `"${getRelativeProjectPath(filePath, ctx.projectRoot)}" uses the deprecated layout filename "__layout__". ` +
        `Rename it to "${fileName.replace(
          /^__layout__/,
          '+layout'
        )}" — support for "__layout__" will be removed in 1.0. ` +
        (ctx.migrateConfig
          ? 'Run "migrateConfig" without dry-run to rename it automatically.'
          : 'Or enable "migrateConfig" to rename it automatically.')
    )
  }
}

/**
 * 把旧布局名 `__layout__` 与根 `__root__` 重命名为 `+layout`
 * @description 仅在 `migrateConfig` 开启时执行；必须在组件过滤与配置配对之前调用，
 *              否则后续步骤仍会引用旧路径。`dry-run` 只打印计划、不落盘。
 *              `keepRoot: true` 时 `__root__` 是有意保留的普通路由，跳过重命名。
 *              目标文件已存在时直接报错：同目录不允许两个布局。
 * @returns 实际重命名的文件数量（dry-run 始终为 0）
 */
export async function migrateLegacyLayoutFiles(
  ctx: SharedScanContext,
  pagesDir: string,
  files: readonly string[],
  dryRun: boolean
): Promise<number> {
  const resolvedPagesDir = path.resolve(pagesDir)
  const legacyFiles = files.filter(file => {
    const fileName = path.basename(file)
    if (isLegacyLayoutFileName(fileName)) return true
    // 只有 pages 根目录的 `__root__` 才算根布局；子目录里的同名文件是普通页面
    return (
      !ctx.keepRoot &&
      path.dirname(path.resolve(file)) === resolvedPagesDir &&
      fileName.split('.')[0] === '__root__'
    )
  })
  if (legacyFiles.length === 0) return 0

  const existing = new Set(files)
  const plans = legacyFiles.map(from => ({
    from,
    to: path.join(
      path.dirname(from),
      path.basename(from).replace(/^(__layout__|__root__)/, '+layout')
    )
  }))

  // 先整体校验再落盘，避免改到一半才发现冲突
  for (const { from, to } of plans) {
    if (existing.has(to) || fs.existsSync(to)) {
      throw new Error(
        `Cannot rename "${getRelativeProjectPath(from, ctx.projectRoot)}" to ` +
          `"${getRelativeProjectPath(to, ctx.projectRoot)}": both files exist. ` +
          `Each directory can contain at most one layout — remove one of them.`
      )
    }
  }

  info(
    `${dryRun ? '[dry-run] Would rename' : 'Renamed'} ${plans.length} legacy layout file(s) to "+layout":`
  )
  plans.forEach(({ from, to }, index) => {
    info(
      `  [${index + 1}/${plans.length}] ${getRelativeProjectPath(from, ctx.projectRoot)} -> ${getRelativeProjectPath(to, ctx.projectRoot)}`
    )
  })
  if (dryRun) {
    info('  (dry run: no files were renamed)')
    return 0
  }

  for (const { from, to } of plans) {
    await fs.promises.rename(from, to)
    // 旧路径的增量缓存与组件名缓存必须一并清掉，否则新布局可能被分配 `_1` 后缀
    ctx.fileModTimes.delete(from)
    clearConfigFileCache(ctx, getRelativeProjectPath(from, ctx.projectRoot))
    removeComponentFromCache(ctx, from)
    invalidateFileCache(from)
    ctx.changedFiles?.add(to)
  }
  return plans.length
}

/**
 * 独立配置文件 `*.config.*` 的一次性提示
 * @description 独立配置仍是受支持路径，但计划在 1.0 移除；每个文件只提示一次，
 *              watch / HMR 不刷屏。已被 `migrateConfig` 删除的文件不会出现在入参里。
 */
export function warnStandaloneConfigFiles(
  ctx: SharedScanContext,
  configFiles: readonly string[]
): void {
  const warned = (ctx.warnedStandaloneConfigFiles ??= new Set<string>())
  const hint = ctx.migrateConfig
    ? ctx.routeConfigName
      ? 'see the earlier migration warning for why it was skipped.'
      : 'enable "routeConfig" to let "migrateConfig" inline it automatically.'
    : 'or enable "migrateConfig" to migrate automatically.'
  for (const filePath of configFiles) {
    if (warned.has(filePath)) continue
    warned.add(filePath)
    warn(
      `"${getRelativeProjectPath(filePath, ctx.projectRoot)}" is a standalone page config file. ` +
        `Standalone config files will be removed in 1.0 — prefer an inline "routeConfig" export in the page, ` +
        hint
    )
  }
}
