/**
 * 代码解析工具
 * @description 提供文件内容读取、默认导出解析、函数格式化等功能
 */
import fs from 'node:fs'

const DEFAULT_EXPORT_REGEX = /export\s+default\s+[\w(\[\]\{\})]+/

/**
 * 检查文件是否有默认导出
 * @param filePath - 目标文件路径
 * @returns 是否存在默认导出
 */
export function hasDefaultExport(filePath: string): boolean {
  try {
    if (!fs.existsSync(filePath)) {
      console.warn(`File not found: ${filePath}`)
      return false
    }

    const content = fs.readFileSync(filePath, 'utf-8')
    return DEFAULT_EXPORT_REGEX.test(content)
  } catch (error) {
    console.error('Read error:', error)
    return false
  }
}

/**
 * 获取文件的默认导出内容
 * @param filePath - 目标文件路径
 * @returns 解析后的默认导出对象，或 null
 */
export function getDefaultExportContent(filePath: string) {
  try {
    const content = fs.readFileSync(filePath, 'utf-8')

    const match = content.match(/export\s+default\s+([\s\S]*?)(?=\n\w|$)/)

    if (!match) {
      console.warn('No export default found in:', filePath)
      return null
    }

    const defaultExportContent = match[1].trim()

    try {
      if (defaultExportContent.startsWith('{')) {
        const getObject = new Function(`return ${defaultExportContent}`)
        return getObject()
      } else if (defaultExportContent.includes('defineConfig(')) {
        const configMatch = defaultExportContent.match(
          /defineConfig\(([\s\S]*)\)$/
        )
        if (configMatch) {
          const getConfig = new Function(`return ${configMatch[1]}`)
          return getConfig()
        }
      }

      return null
    } catch (parseError) {
      console.error('Error parsing export default content:', parseError)
      return null
    }
  } catch (error) {
    console.error('Error reading file:', error)
    return null
  }
}

/**
 * 将函数声明转换为箭头函数形式
 * @param str - 函数字符串
 * @returns 箭头函数字符串
 */
function convertFunctionToArrow(str: string): string {
  let index = skipWhitespace(str, 0)

  let hasAsync = false
  if (
    index + 5 <= str.length &&
    str.slice(index, index + 5).toLowerCase() === 'async'
  ) {
    hasAsync = true
    index = skipWhitespace(str, index + 5)
  }

  if (index < str.length && str[index] === '(') {
    const parenEnd = findMatchingParen(str, index)
    if (parenEnd !== -1) {
      let afterParenIndex = skipWhitespace(str, parenEnd + 1)
      if (
        afterParenIndex + 1 < str.length &&
        str[afterParenIndex] === '=' &&
        str[afterParenIndex + 1] === '>'
      ) {
        return str
      }
    }
  }

  const firstParen = str.indexOf('(')
  if (firstParen === -1) return str

  const lastParen = findMatchingParen(str, firstParen)
  if (lastParen === -1) return str

  const params = str.slice(firstParen, lastParen + 1)
  const body = str.slice(lastParen + 1)

  return (hasAsync ? 'async ' : '') + params + ' => ' + body
}

/**
 * 跳过字符串中的空白字符
 * @param str - 输入字符串
 * @param startIndex - 起始索引
 * @returns 下一个非空白字符的索引
 */
function skipWhitespace(str: string, startIndex: number): number {
  while (startIndex < str.length && /\s/.test(str[startIndex])) {
    startIndex++
  }
  return startIndex
}

/**
 * 查找匹配的右括号
 * @param str - 输入字符串
 * @param startIndex - 左括号索引
 * @returns 匹配的右括号索引，未找到返回 -1
 */
function findMatchingParen(str: string, startIndex: number): number {
  let parenCount = 0
  let inString = false
  let stringChar = ''

  for (let i = startIndex; i < str.length; i++) {
    const char = str[i]

    if (char === '"' || char === "'" || char === '`') {
      if (!inString) {
        inString = true
        stringChar = char
      } else if (char === stringChar) {
        inString = false
      }
      continue
    }

    if (inString) continue

    if (char === '(') {
      parenCount++
    } else if (char === ')') {
      parenCount--
      if (parenCount === 0) {
        return i
      }
    }
  }

  return -1
}

/**
 * 格式化配置对象中的函数，转换为占位符字符串以便后续替换
 * @param filePath - 源文件路径
 * @param content - 配置对象
 * @param cachedFunctions - 缓存函数字符串的 Map
 * @returns 格式化后的配置对象
 */
export const formatFunction = <T extends Record<string, unknown>>(
  filePath: string,
  content: T,
  cachedFunctions: Map<string, string>
): Record<string, unknown> => {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(content)) {
    if (typeof value === 'function') {
      const functionKey = `${filePath}-${key}`
      result[key] = functionKey
      cachedFunctions.set(
        functionKey,
        `<start>${convertFunctionToArrow(value.toString())}</end>`
      )
    } else {
      result[key] = value
    }
  }
  return result
}
