/**
 * 代码格式化工具
 * @description 提供简单但实用的代码格式化功能
 */

/**
 * 格式化 JavaScript/TypeScript/TSX/JSX 代码
 * @param code - 原始代码
 * @param indentSize - 缩进大小，默认为 2
 * @returns 格式化后的代码
 */
export function formatCode(code: string, indentSize: number = 2): string {
  let formatted = code
  // 移除每行开头和结尾多余的空白
  formatted = formatted
    .split('\n')
    .map(line => line.trimEnd())
    .join('\n')

  // 处理基本的缩进逻辑
  let indentLevel = 0
  const lines = formatted.split('\n')
  const result: string[] = []

  // 先清理连续的空行
  const cleanedLines: string[] = []
  let emptyCount = 0
  for (const line of lines) {
    if (line.trim() === '') {
      emptyCount++
      if (emptyCount <= 2) {
        cleanedLines.push(line)
      }
    } else {
      emptyCount = 0
      cleanedLines.push(line)
    }
  }

  for (const line of cleanedLines) {
    const trimmedLine = line.trim()
    if (!trimmedLine) {
      result.push('')
      continue
    }

    // 减少缩进的情况：行以 } 或 ] 或 ) 结尾
    const hasCloseBracket = /^\s*[}\])]/.test(trimmedLine)
    if (hasCloseBracket && indentLevel > 0) {
      indentLevel--
    }

    // 计算正确的缩进
    const indent = ' '.repeat(indentLevel * indentSize)
    const formattedLine = indent + trimmedLine
    result.push(formattedLine)

    // 增加缩进的情况：行以 { 或 [ 或 ( 结尾
    const hasOpenBracket = /[{[\(]\s*$/.test(trimmedLine)
    const hasOpenBracketStart = /^\s*[{[\(]/.test(trimmedLine)
    if (hasOpenBracket || hasOpenBracketStart) {
      // 检查是否有在同一行闭合的括号
      const openCount = (trimmedLine.match(/[{[\(]/g) || []).length
      const closeCount = (trimmedLine.match(/[}\])]/g) || []).length
      if (openCount > closeCount) {
        indentLevel++
      }
    }
  }

  // 最后处理一些常见的情况
  let finalResult = result.join('\n')

  // 处理 import/export 语句周围的空行
  finalResult = finalResult.replace(/(import\s+.*\n)(import\s)/g, '$1$2')
  finalResult = finalResult.replace(/(export\s+.*\n)(export\s)/g, '$1$2')

  return finalResult
}
