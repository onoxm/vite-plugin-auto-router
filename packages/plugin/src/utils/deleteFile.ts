import fs from 'node:fs'

export const deleteFile = (filePath: string) => {
  try {
    if (!fs.existsSync(filePath)) return
    fs.unlinkSync(filePath)
  } catch (error) {
    console.error('删除文件失败:', error)
  }
}

export const deleteDir = (dirPath: string) => {
  try {
    if (!fs.existsSync(dirPath)) return
    fs.rmSync(dirPath, { recursive: true })
  } catch (error) {
    console.error('删除目录失败:', error)
  }
}
