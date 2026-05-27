/**
 * 文件操作工具
 * @description 提供文件和目录的删除、创建、写入等功能
 */
import fs from 'node:fs'
import path from 'node:path'

/**
 * 删除单个文件
 * @param filePath - 目标文件路径
 */
export const deleteFile = (filePath: string) => {
  try {
    if (!fs.existsSync(filePath)) return
    fs.unlinkSync(filePath)
  } catch (error) {
    console.error('删除文件失败:', error)
  }
}

/**
 * 递归删除目录
 * @param dirPath - 目标目录路径
 */
export const deleteDir = (dirPath: string) => {
  try {
    if (!fs.existsSync(dirPath)) return
    fs.rmSync(dirPath, { recursive: true })
  } catch (error) {
    console.error('删除目录失败:', error)
  }
}

/**
 * 确保目录存在，不存在则递归创建
 * @param dirPath - 目录路径
 */
export function ensureDirSync(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true })
  }
}

/**
 * 同步写入文件，自动创建所需目录
 * @param filePath - 目标文件路径
 * @param content - 写入内容
 */
export function writeFileSync(filePath: string, content: string): void {
  const dir = path.dirname(filePath)
  ensureDirSync(dir)
  fs.writeFileSync(filePath, content, 'utf-8')
}

/**
 * 异步写入文件，自动创建所需目录
 * @param filePath - 目标文件路径
 * @param content - 写入内容
 */
export async function writeFile(
  filePath: string,
  content: string
): Promise<void> {
  const dir = path.dirname(filePath)
  await fs.promises.mkdir(dir, { recursive: true })
  await fs.promises.writeFile(filePath, content, 'utf-8')
}
