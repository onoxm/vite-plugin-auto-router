/**
 * 路径处理工具
 * @description 提供路径格式化、相对路径计算、跨平台路径适配等功能
 */
import path from 'node:path'
import { SOURCE_FILE_EXTENSIONS } from './constants'

/**
 * 格式化 pages 目录路径
 * @param pagesDir - 原始目录路径
 * @returns 标准化的目录路径（移除前导 ./ 和 /、末尾 /）
 */
export const formatPagesDir = (pagesDir: string) => {
  let result = pagesDir

  if (result.startsWith('./')) result = result.slice(2)
  else if (result.startsWith('/')) result = result.slice(1)

  if (result.endsWith('/')) result = result.slice(0, -1)

  return result
}

/**
 * 计算相对路径
 * @param currentPath - 当前路径
 * @param targetPath - 目标路径
 * @returns 从当前路径到目标路径的相对路径
 */
export function getRelativePath(
  currentPath: string,
  targetPath: string
): string {
  let normalizedCurrent = path.resolve(currentPath)
  const currentExt = path.extname(normalizedCurrent).toLowerCase()
  if (
    SOURCE_FILE_EXTENSIONS.includes(
      currentExt as (typeof SOURCE_FILE_EXTENSIONS)[number]
    )
  ) {
    normalizedCurrent = path.dirname(normalizedCurrent)
  }

  const normalizedTarget = path.resolve(targetPath)
  return path.relative(normalizedCurrent, normalizedTarget)
}

/**
 * 相对路径 → 合法模块说明符
 * @description `path.relative` 在目标位于基准目录之下时返回**不带**前缀的路径
 *              （如 `pages/foo.tsx`），直接用作 import 说明符会被当成裸模块
 *              （node_modules 包名）解析而失败。此处统一补 `./`，保证相对语义。
 * @param relativePath - 相对路径（已归一化为 `/` 分隔）
 * @returns 可直接用于 import / dynamic import 的模块说明符
 */
export const toRelativeSpecifier = (relativePath: string): string =>
  relativePath.startsWith('.') || relativePath.startsWith('/')
    ? relativePath
    : `./${relativePath}`

const WINDOWS_SLASH_REGEX = /\\/g

/**
 * 将 Windows 路径分隔符替换为 Unix 风格
 * @param filePath - 原始路径
 * @returns 标准化的路径字符串
 */
export const normalizePathWithWindows = (filePath: string): string => {
  return filePath.replace(WINDOWS_SLASH_REGEX, '/')
}

/**
 * 获取相对于项目根目录的路径
 * @param filePath - 目标文件路径
 * @param projectRoot - 项目根目录
 * @returns 标准化的相对路径
 */
export const getRelativeProjectPath = (
  filePath: string,
  projectRoot: string
): string => {
  return normalizePathWithWindows(path.relative(projectRoot, filePath))
}

/**
 * 在路径段边界处剥离目录前缀
 * @description `String.prototype.replace(string, '')` 是子串替换且只替换首次出现：
 *              `'/pages-old/user'.replace('/pages', '')` 会得到 `-old/user`，
 *              任何「目录名是 pagesDir 前缀」的布局都会被截错。
 *              此处在段边界处匹配 —— 仅当 `target === prefix` 或以 `${prefix}/` 开头时
 *              才剥离，否则原样返回，避免误截。
 * @param target - 待处理路径（应为 `/` 归一化）
 * @param prefix - 要剥离的目录前缀，允许带尾部 `/`
 */
export const stripDirPrefix = (target: string, prefix: string): string => {
  const normalized = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
  if (normalized === '' || normalized === '/') return target
  if (target === normalized) return ''
  if (target.startsWith(`${normalized}/`)) {
    return target.slice(normalized.length)
  }
  return target
}

/**
 * 替换路径的最后一段（文件名），整段精确匹配
 * @description 与 `String.prototype.replace(string, …)` 的关键区别是**不做子串替换**：
 *              只有当路径的 basename 恰好等于 `from` 时才替换。因此
 *              `'/src/pages/myindex.ts/list.tsx'`（目录名本身含 `index.ts`）
 *              不会被误改成 `'/src/pages/myindex.config.ts/list.tsx'`。
 * @param filePath - 路径（应为 `/` 归一化）
 * @param from - 原文件名（含扩展名，整段）
 * @param to - 新文件名；传空串表示删除该文件段，返回其所在目录
 */
export const replaceBasename = (
  filePath: string,
  from: string,
  to: string
): string => {
  if (path.basename(filePath) !== from) return filePath
  const dir = path.dirname(filePath)
  if (to === '') return dir === '.' ? '' : dir
  const prefix = dir === '.' ? '' : dir.endsWith('/') ? dir : `${dir}/`
  return `${prefix}${to}`
}
