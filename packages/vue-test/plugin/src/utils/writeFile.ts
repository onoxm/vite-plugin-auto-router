import fs from 'node:fs'
import path from 'node:path'

/**
 * 确保目录存在，不存在则递归创建
 */
export function ensureDirSync(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true })
  }
}

/**
 * 同步写入文件（自动创建目录）
 */
export function writeFileSync(filePath: string, content: string): void {
  const dir = path.dirname(filePath)
  ensureDirSync(dir)
  fs.writeFileSync(filePath, content, 'utf-8')
}

/**
 * 异步写入文件（自动创建目录）
 */
export async function writeFile(
  filePath: string,
  content: string
): Promise<void> {
  const dir = path.dirname(filePath)
  await fs.promises.mkdir(dir, { recursive: true })
  await fs.promises.writeFile(filePath, content, 'utf-8')
}
