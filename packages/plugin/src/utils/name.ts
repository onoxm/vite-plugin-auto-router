/**
 * 组件名称生成工具
 * @description 提供根据文件路径生成唯一组件名称的功能
 */
import path from 'node:path'

const PATH_SEPARATOR_REGEX = /[/\\]/
const NON_ALPHANUMERIC_REGEX = /[^a-zA-Z0-9]/g
const LEADING_DIGIT_REGEX = /^(\d)/

/**
 * 将字符串首字母大写
 * @param str - 输入字符串
 * @returns 首字母大写的字符串
 */
export const capitalize = (str: string): string => {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase()
}

/**
 * 清理路径部分，替换非字母数字字符
 * @param part - 路径的一部分
 * @returns 清理后的字符串
 */
const cleanPathPart = (part: string): string => {
  return part
    .replace(NON_ALPHANUMERIC_REGEX, '_')
    .replace(LEADING_DIGIT_REGEX, '_$1')
}

/**
 * 根据文件路径生成组件名称
 * @param filePath - 源文件路径
 * @returns 组件名称（帕斯卡命名）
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

/**
 * 生成唯一组件名称（如果存在同名则添加序号）
 * @param baseName - 基础名称
 * @param componentNames - 已存在的组件名称集合
 * @returns 唯一的组件名称
 */
export const generateUniqueComponentName = (
  baseName: string,
  componentNames: Set<string>
): string => {
  if (!componentNames.has(baseName)) {
    componentNames.add(baseName)
    return baseName
  }

  let counter = 1
  while (componentNames.has(`${baseName}_${counter}`)) {
    counter++
  }
  return `${baseName}_${counter}`
}
