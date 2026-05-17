/**
 * 文件扫描工具
 * @description 替代 fast-glob 的简单实现，支持递归扫描目录
 */
import fs from 'node:fs'
import path from 'node:path'

/**
 * 同步扫描目录，查找匹配的文件
 * @param pattern 文件模式，如 '**\/*.{js,ts}'（注意转义）
 * @param cwd 工作目录
 * @returns 匹配的文件路径数组（绝对路径）
 */
export function globSync(pattern: string, cwd: string): string[] {
  const results: string[] = []

  // 解析模式
  const { extensions } = parsePattern(pattern)

  function scanDir(dir: string) {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true })

      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name)

        if (entry.isDirectory()) {
          scanDir(fullPath)
        } else if (entry.isFile()) {
          if (matchesExtension(entry.name, extensions)) {
            results.push(normalizePathWithWindows(fullPath))
          }
        }
      }
    } catch {
      // 忽略无法访问的目录
    }
  }

  scanDir(cwd)
  return results
}

/**
 * 解析文件模式
 * @param pattern 模式字符串，如 '**\/*.{js,ts,jsx,tsx}'
 * @returns 扩展名数组
 */
function parsePattern(pattern: string): {
  extensions: string[]
} {
  // 匹配类似 '**/*.{js,ts,jsx,tsx}' 或 '**/*.config.{js,ts}' 的模式
  const extMatch = pattern.match(/\{([^}]+)\}/)
  let extensions: string[] = []

  if (extMatch) {
    extensions = extMatch[1].split(',')
  } else {
    // 如果没有 {}，尝试直接提取扩展名
    const ext = path.extname(pattern)
    if (ext) {
      extensions = [ext.slice(1)]
    }
  }

  return { extensions }
}

/**
 * 检查文件是否匹配任一扩展名
 * @param filename 文件名
 * @param extensions 扩展名数组（不含点）
 * @returns 是否匹配
 */
function matchesExtension(filename: string, extensions: string[]): boolean {
  const ext = path.extname(filename).slice(1)
  return extensions.includes(ext)
}

/**
 * 标准化路径，将 Windows 反斜杠替换为正斜杠
 * @param filePath 文件路径
 * @returns 标准化后的路径
 */
function normalizePathWithWindows(filePath: string): string {
  return filePath.replace(/\\/g, '/')
}
