import path from 'node:path'

/**
 * 计算从当前路径到目标路径的相对路径
 * @param currentPath 当前路径
 * @param targetPath 目标路径
 * @returns 从当前路径到目标路径的相对路径
 * @example
 * getRelativePath('/a/b/c', '/a/d/e') // 返回 '../../d/e'
 * getRelativePath('/a/b', '/a/b/c') // 返回 'c'
 */
export function getRelativePath(
  currentPath: string,
  targetPath: string
): string {
  let normalizedCurrent = path.resolve(currentPath)
  if (
    normalizedCurrent.endsWith('.js') ||
    normalizedCurrent.endsWith('.jsx') ||
    normalizedCurrent.endsWith('.ts') ||
    normalizedCurrent.endsWith('.tsx')
  ) {
    const normalizedCurrentArr = normalizedCurrent.split('\\')
    normalizedCurrent = normalizedCurrentArr.slice(0, -1).join('\\')
  }

  const normalizedTarget = path.resolve(targetPath)
  return path.relative(normalizedCurrent, normalizedTarget)
}
