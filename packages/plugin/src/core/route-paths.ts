/**
 * 路由路径工具函数
 * @description 提供路由路径的解析、标准化、组件/配置文件名互转等纯函数工具
 */

import path from 'node:path'
import type { FrameworkConfig } from './routes-builder'
import type { PageConfigBase } from './scanner'

// ============================================================================
// 常量 & 基础工具
// ============================================================================

const PATH_REPLACEMENTS: Record<string, string> = {
  '/home': '/',
  '/__root__': '/'
}

// ============================================================================
// 路径工具
// ============================================================================

export const getBasename = (filePath: string, ext?: string): string => {
  return path.basename(filePath, ext)
}

export const getDirname = (filePath: string): string => {
  const dir = path.dirname(filePath)
  if (dir === '.' || dir === '/' || dir === '') return ''
  return dir
}

export const getComponentExt = (
  componentExts: string[],
  isTs: boolean
): string => {
  return isTs ? componentExts[0] : (componentExts[1] ?? componentExts[0])
}

export const getConfigFileName = (
  pagePath: string,
  isTs: boolean,
  config: FrameworkConfig,
  identifier: string
): string => {
  const configExt = `${isTs ? 'ts' : 'js'}`
  const componentExt = getComponentExt(config.componentExts, isTs)
  if (pagePath.endsWith(componentExt)) {
    return pagePath.slice(0, -componentExt.length) + `${identifier}${configExt}`
  }
  const indexExt = config.normalizedIndexExts[isTs ? 0 : 1]
  return pagePath.replace(indexExt, `index${identifier}${configExt}`)
}

export const getCompPathFromConfig = (
  configPath: string,
  isTs: boolean,
  config: FrameworkConfig,
  identifier: string
): string => {
  const configExt = `${identifier}${isTs ? 'ts' : 'js'}`
  if (configPath.endsWith(configExt)) {
    const fileName = getBasename(configPath, configExt)
    const indexExt = config.normalizedIndexExts[isTs ? 0 : 1]
    if (fileName === 'index') {
      return configPath.replace(`index${configExt}`, indexExt)
    }
    const componentExt = getComponentExt(config.componentExts, isTs)
    return configPath.slice(0, -configExt.length) + componentExt
  }
  const indexExt = config.normalizedIndexExts[isTs ? 0 : 1]
  return configPath.replace(`index${configExt}`, indexExt)
}

/**
 * 从配置文件路径中提取原始路由路径
 * @param pagesDir pages 目录的相对路径，**必须带前导斜杠**（如 '/src/pages'），
 *                 用于从 configPath 中截取去掉前缀后的部分
 */
export const getRawPathFromConfig = (
  configPath: string,
  pagesDir: string,
  isTs: boolean,
  identifier: string
): string => {
  const configExt = `${identifier}${isTs ? 'ts' : 'js'}`
  if (configPath.endsWith(configExt)) {
    const fileName = getBasename(configPath, configExt)
    const dirPath = getDirname(configPath).replace(pagesDir, '')
    if (fileName === 'index') {
      return dirPath || '/'
    }
    return dirPath ? `${dirPath}/${fileName}` : `/${fileName}`
  }
  return (
    configPath.replace(pagesDir, '').replace(`/index${configExt}`, '') || '/'
  )
}

// ============================================================================
// 路径标准化
// ============================================================================

const checkKeepSpecialPath = (
  pathStr: string,
  keepHome: boolean,
  keepRoot: boolean
): string | undefined => {
  if (keepHome && pathStr === '/home') return '/home'
  if (keepRoot && pathStr === '/__root__') return '/__root__'
  return PATH_REPLACEMENTS[pathStr]
}

export const normalizePath = (
  pathStr: string,
  keepHome: boolean,
  keepRoot: boolean,
  notFoundPath: string
): string => {
  const normalized = checkKeepSpecialPath(pathStr, keepHome, keepRoot)
  if (normalized) return normalized

  const lowerPath = pathStr.toLowerCase()
  if (lowerPath === '/notfound' || pathStr === '/404') return notFoundPath

  return pathStr
}

// ============================================================================
// 内部辅助：格式化 page module
// ============================================================================

/**
 * 将 { pagesComponent, pagesConfig } 格式化为 [configPath, pageConfig][] 数组
 */
export const formatPageModule = (
  pagesString: Record<string, string>,
  pagesModule: Record<string, PageConfigBase>,
  isTs: boolean,
  config: FrameworkConfig,
  identifier: string
): [string, PageConfigBase][] => {
  return Object.keys(pagesString).map(page => {
    const configKey = getConfigFileName(page, isTs, config, identifier)
    return [configKey, pagesModule[configKey] || {}]
  })
}
