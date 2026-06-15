/**
 * 路径处理工具
 * @description 提供路径格式化、相对路径计算、跨平台路径适配等功能
 */
import path from 'node:path'

const SOURCE_FILE_EXTENSIONS = ['.js', '.jsx', '.ts', '.tsx', '.vue'] as const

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
