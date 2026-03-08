import path from 'node:path'
import { normalizePathWithWindows } from './normalizePathWithWindows'

/**
 * 获取相对于项目根目录的路径
 */
export const getRelativeProjectPath = (
  filePath: string,
  projectRoot: string
): string => {
  return normalizePathWithWindows(path.relative(projectRoot, filePath))
}
