const WINDOWS_SLASH_REGEX = /\\/g
/**
 * 规范化路径，将 Windows 反斜杠转换为正斜杠
 */
export const normalizePathWithWindows = (filePath: string): string => {
  return filePath.replace(WINDOWS_SLASH_REGEX, '/')
}
