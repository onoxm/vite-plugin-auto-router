import fs from 'node:fs'

const DEFAULT_EXPORT_REGEX = /export\s+default\s+[\w(\[\]\{\})]+/

/**
 * 检查文件是否有默认导出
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
