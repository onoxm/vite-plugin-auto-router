/**
 * 文件操作工具
 * @description 提供文件和目录的删除、创建、写入等功能
 */
import fs from 'node:fs'
import path from 'node:path'
import { formatCode } from './format'
import { tryFormatWithProject } from './projectFormatter'

/**
 * 判断是否是代码文件（需要格式化的文件）
 */
const isCodeFile = (filePath: string): boolean => {
  const ext = path.extname(filePath)
  return ['.ts', '.tsx', '.js', '.jsx', '.vue'].includes(ext)
}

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
 * 格式化代码内容
 * @param filePath - 文件路径
 * @param content - 代码内容
 * @param projectRoot - 项目根目录（用于检测项目格式化工具）
 * @returns 格式化后的代码
 */
function formatContent(
  filePath: string,
  content: string,
  projectRoot?: string
): string {
  if (!isCodeFile(filePath)) {
    return content
  }

  let finalContent = content

  // 先尝试使用项目的格式化工具
  if (projectRoot) {
    try {
      const projectFormatted = tryFormatWithProject(
        filePath,
        finalContent,
        projectRoot
      )
      if (projectFormatted !== undefined) {
        return projectFormatted
      }
    } catch {
      // 项目格式化工具失败，继续使用自己的
    }
  }

  // 使用自己的格式化工具作为回退
  try {
    finalContent = formatCode(finalContent)
  } catch {
    // 格式化失败则使用原始内容
  }

  return finalContent
}

/**
 * 同步写入文件，自动创建所需目录，代码文件自动格式化
 * @param filePath - 目标文件路径
 * @param content - 写入内容
 * @param projectRoot - 项目根目录（用于检测项目格式化工具）
 */
export function writeFileSync(
  filePath: string,
  content: string,
  projectRoot?: string
): void {
  const dir = path.dirname(filePath)
  ensureDirSync(dir)
  const finalContent = formatContent(filePath, content, projectRoot)
  fs.writeFileSync(filePath, finalContent, 'utf-8')
}

/**
 * 异步写入文件，自动创建所需目录，代码文件自动格式化
 * @param filePath - 目标文件路径
 * @param content - 写入内容
 * @param projectRoot - 项目根目录（用于检测项目格式化工具）
 */
export async function writeFile(
  filePath: string,
  content: string,
  projectRoot?: string
): Promise<void> {
  const dir = path.dirname(filePath)
  await fs.promises.mkdir(dir, { recursive: true })
  const finalContent = formatContent(filePath, content, projectRoot)
  await fs.promises.writeFile(filePath, finalContent, 'utf-8')
}
