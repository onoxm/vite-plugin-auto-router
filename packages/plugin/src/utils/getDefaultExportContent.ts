import fs from 'node:fs'

/**
 * 获取文件的默认导出内容
 */
export function getDefaultExportContent(filePath: string) {
  try {
    const content = fs.readFileSync(filePath, 'utf-8')

    // 匹配 export default 后面的内容
    const match = content.match(/export\s+default\s+([\s\S]*?)(?=\n\w|$)/)

    if (!match) {
      console.warn('No export default found in:', filePath)
      return null
    }

    // 提取内容
    const defaultExportContent = match[1].trim()

    // 尝试解析为对象
    try {
      // 对于对象，使用 eval 或 Function 执行
      if (defaultExportContent.startsWith('{')) {
        // 使用 Function 构造函数来执行，更安全
        const getObject = new Function(`return ${defaultExportContent}`)
        return getObject()
      }
      // 对于函数调用，如 defineConfig({...})
      else if (defaultExportContent.includes('defineConfig(')) {
        // 提取 defineConfig 的参数
        const configMatch = defaultExportContent.match(/defineConfig([\s\S]*)$/)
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
