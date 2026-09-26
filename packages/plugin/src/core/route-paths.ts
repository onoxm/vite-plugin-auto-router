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

/**
 * 配置文件可能使用的扩展名（不含前导点）
 * 支持 ts/tsx/js/jsx
 */
const CONFIG_EXTS = ['tsx', 'jsx', 'ts', 'js']

/**
 * 从配置文件路径中检测其实际使用的扩展名（如 .config.tsx、.config.ts）
 * @returns 完整的配置后缀（如 '.config.tsx'）；无法识别时返回 null
 */
function detectConfigExt(
  configPath: string,
  identifier: string
): string | null {
  // 按长度降序尝试，确保 .config.tsx 优先于 .config.ts 匹配
  for (const ext of CONFIG_EXTS) {
    const configExt = `${identifier}${ext}`
    if (configPath.endsWith(configExt)) return configExt
  }
  return null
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
  componentExts: FrameworkConfig['componentExts'],
  isTs: boolean
): string => {
  return isTs ? componentExts.ts : componentExts.js
}

/**
 * 根据组件路径与指定配置后缀（如 '.config.tsx'）构造配置文件路径
 */
function buildConfigFileName(
  pagePath: string,
  configExt: string,
  config: FrameworkConfig,
  isTs: boolean
): string {
  const componentExt = getComponentExt(config.componentExts, isTs)
  if (pagePath.endsWith(componentExt)) {
    return pagePath.slice(0, -componentExt.length) + configExt
  }
  const indexExt = config.normalizedIndexExts[isTs ? 0 : 1]
  return pagePath.replace(indexExt, `index${configExt}`)
}

export const getConfigFileName = (
  pagePath: string,
  isTs: boolean,
  config: FrameworkConfig,
  identifier: string
): string => {
  const configExt = `${identifier}${isTs ? 'ts' : 'js'}`
  return buildConfigFileName(pagePath, configExt, config, isTs)
}

export const getCompPathFromConfig = (
  configPath: string,
  isTs: boolean,
  config: FrameworkConfig,
  identifier: string
): string => {
  const configExt = detectConfigExt(configPath, identifier)
  if (!configExt) {
    throw new Error(
      `getCompPathFromConfig: expected path ending with "${identifier}{${CONFIG_EXTS.join(
        ','
      )}}", got "${configPath}"`
    )
  }
  const fileName = getBasename(configPath, configExt)
  if (fileName === 'index') {
    const indexExt = config.normalizedIndexExts[isTs ? 0 : 1]
    return configPath.replace(`index${configExt}`, indexExt)
  }
  const componentExt = getComponentExt(config.componentExts, isTs)
  return configPath.slice(0, -configExt.length) + componentExt
}

/**
 * 在路径段边界处剥离目录前缀
 * @description `String.prototype.replace(string, '')` 是子串替换且只替换首次出现：
 *              `'/pages-old/user'.replace('/pages', '')` 会得到 `-old/user`，
 *              任何「目录名是 pagesDir 前缀」的布局都会被截错。
 *              此处在段边界处匹配 —— 仅当 `target === prefix` 或以 `${prefix}/` 开头时
 *              才剥离，否则原样返回，避免误截。
 */
const stripDirPrefix = (target: string, prefix: string): string => {
  const normalized = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
  if (normalized === '' || normalized === '/') return target
  if (target === normalized) return ''
  if (target.startsWith(`${normalized}/`))
    return target.slice(normalized.length)
  return target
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
  const configExt = detectConfigExt(configPath, identifier)
  if (configExt) {
    const fileName = getBasename(configPath, configExt)
    const dirPath = stripDirPrefix(getDirname(configPath), pagesDir)
    if (fileName === 'index') {
      return dirPath || '/'
    }
    return dirPath ? `${dirPath}/${fileName}` : `/${fileName}`
  }
  // 回退：按 isTs 推断扩展名进行兜底清理
  const fallbackExt = `${identifier}${isTs ? 'ts' : 'js'}`
  return (
    stripDirPrefix(configPath, pagesDir).replace(`/index${fallbackExt}`, '') ||
    '/'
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
 * 尝试所有可能的配置扩展名（ts/tsx、js/jsx）匹配实际存在的配置文件
 */
export const formatPageModule = (
  pagesString: Record<string, string>,
  pagesModule: Record<string, PageConfigBase>,
  isTs: boolean,
  config: FrameworkConfig,
  identifier: string
): [string, PageConfigBase][] => {
  // 按 isTs 决定候选扩展名，优先 JSX 变体（更明确）
  const configExts = isTs
    ? [`${identifier}tsx`, `${identifier}ts`]
    : [`${identifier}jsx`, `${identifier}js`]

  return Object.keys(pagesString).map(page => {
    for (const ext of configExts) {
      const configKey = buildConfigFileName(page, ext, config, isTs)
      if (pagesModule[configKey]) {
        return [configKey, pagesModule[configKey]]
      }
    }
    // 未找到配置文件，返回规范 key 与空配置
    const configKey = getConfigFileName(page, isTs, config, identifier)
    return [configKey, pagesModule[configKey] || {}]
  })
}
