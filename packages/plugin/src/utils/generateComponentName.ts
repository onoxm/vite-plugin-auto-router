import path from 'node:path'

const PATH_SEPARATOR_REGEX = /[/\\]/
const NON_ALPHANUMERIC_REGEX = /[^a-zA-Z0-9]/g
const LEADING_DIGIT_REGEX = /^(\d)/

/**
 * 首字母大写
 */
export const capitalize = (str: string): string => {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase()
}

/**
 * 清理路径部分，替换非字母数字字符
 */
const cleanPathPart = (part: string): string => {
  return part
    .replace(NON_ALPHANUMERIC_REGEX, '_')
    .replace(LEADING_DIGIT_REGEX, '_$1')
}

/**
 * 根据路径生成符合 React 组件规范的组件名
 * @param filePath 文件路径
 * @returns 符合 React 组件规范的组件名
 * @example
 * generateComponentName('/pages/user/[id]/index.tsx') // 返回 'User_Id_Index'
 * generateComponentName('/pages/about.tsx') // 返回 'About'
 * generateComponentName('/pages/lib/[id].tsx') // 返回 'Lib_Id'
 */
export function generateComponentName(filePath: string): string {
  const extname = path.extname(filePath)
  const basename = path.basename(filePath, extname)
  const dirname = path.dirname(filePath)

  const parts = dirname.split(PATH_SEPARATOR_REGEX).filter(Boolean)

  if (basename !== 'index' && basename !== 'Index') {
    parts.push(basename)
  }

  const componentName = parts
    .map(part => {
      const cleaned = cleanPathPart(part)
      return cleaned.split('_').map(capitalize).join('')
    })
    .join('')

  return componentName || 'Component'
}
