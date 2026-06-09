/**
 * 杂项工具函数
 * @description 提供路径参数转换、模板标签处理、项目类型检测等功能
 */
import fs from 'node:fs'
import path from 'node:path'

/**
 * 默认路由文件路径映射
 * @description 根据框架和是否使用 TypeScript 映射到对应的默认输出路径
 */
const ROUTER_FILE_MAP: Record<'react' | 'vue', Record<'ts' | 'js', string>> = {
  react: {
    ts: 'src/router/autoRouter.tsx',
    js: 'src/router/autoRouter.jsx'
  },
  vue: {
    ts: 'src/router/autoRouter.ts',
    js: 'src/router/autoRouter.js'
  }
}

/**
 * 检查数组对象中是否有重复的属性值
 * @param items - 对象数组
 * @param propName - 要检查的属性名
 * @returns 是否存在重复
 */
export const hasDuplicateProperty = <T>(items: T[], propName: keyof T) => {
  const seenValues = new Set<T[keyof T]>()
  return items.some(item => {
    if (seenValues.has(item[propName])) {
      return true
    }
    seenValues.add(item[propName])
    return false
  })
}

/**
 * 移除字符串中的自定义标签（单次）
 * @param str - 输入字符串
 * @returns 清理后的字符串
 */
function removeCustomTagFunctionFromJSX(str: string): string {
  return str.replace(/"<start>([\s\S]*?)<\/end>"/g, '$1')
}

/**
 * 移除字符串中的所有自定义标签（循环直到没有匹配）
 * @param str - 输入字符串
 * @returns 清理后的字符串
 */
export function removeCustomTagFunctionFromJSXAll(str: string): string {
  let result = str

  while (true) {
    const newResult = removeCustomTagFunctionFromJSX(result)
    if (newResult === result) break
    result = newResult
  }

  return result
}

/**
 * 将路径中的方括号参数转换为冒号参数（路由参数格式）
 * @param str - 路径字符串
 * @param isTs - 是否使用 TypeScript
 * @param config - 框架配置
 * @returns 转换后的路径
 */
export const replaceBracketsWithColon = (
  str: string,
  isTs: boolean,
  config: { componentExts: string[] }
) => {
  const componentExt = isTs
    ? config.componentExts[0]
    : (config.componentExts[1] ?? config.componentExts[0])
  return str.replace(/\[([^\]]+)\]/g, ':$1').replace(componentExt, '')
}

/**
 * 检测项目是否使用 TypeScript
 * @param projectRoot - 项目根目录
 * @returns 是否是 TypeScript 项目
 */
export const useTs = (projectRoot: string) => {
  return fs.existsSync(path.resolve(projectRoot, 'tsconfig.json'))
}

/**
 * 格式化路由文件路径
 * @param framework - 框架类型
 * @param projectRoot - 项目根目录
 * @param routesFile - 可选的自定义路由文件路径
 * @returns 完整的路由文件路径
 */
export const formatRoutesFile = (
  framework: 'react' | 'vue',
  projectRoot: string,
  routesFile?: string
) => {
  let resultRoutesFile = routesFile
  if (!resultRoutesFile) {
    resultRoutesFile = path.resolve(
      projectRoot,
      ROUTER_FILE_MAP[framework][useTs(projectRoot) ? 'ts' : 'js']
    )
  } else {
    resultRoutesFile = path.resolve(projectRoot, resultRoutesFile)
  }
  return resultRoutesFile
}
