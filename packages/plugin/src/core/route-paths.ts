/**
 * 路由路径工具函数
 * @description 提供路由路径的解析、标准化、组件/配置文件名互转等纯函数工具
 */

import path from 'node:path'
import { replaceBasename, stripDirPrefix } from '../utils/path'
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
  return replaceBasename(pagePath, indexExt, `index${configExt}`)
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
    return replaceBasename(configPath, `index${configExt}`, indexExt)
  }
  const componentExt = getComponentExt(config.componentExts, isTs)
  return configPath.slice(0, -configExt.length) + componentExt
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
    replaceBasename(
      stripDirPrefix(configPath, pagesDir),
      `index${fallbackExt}`,
      ''
    ) || '/'
  )
}

// ============================================================================
// 路由分组（`(name)` 目录段）
// ============================================================================

/**
 * 判断单个路径段是否为路由分组目录（形如 `(name)`）
 * @description 分组目录不占用 URL 段，仅用于组织文件。空名、`.`、`..`
 *              以及名字内再含括号的写法都不算分组。
 */
export const isGroupSegment = (segment: string): boolean => {
  if (segment.length < 3) return false
  if (!segment.startsWith('(') || !segment.endsWith(')')) return false

  const name = segment.slice(1, -1)
  if (name === '' || name === '.' || name === '..') return false
  return !name.includes('(') && !name.includes(')')
}

/**
 * 剥掉路径中的所有分组段，得到最终 URL 路径
 * @description `/order/(detail)/x` → `/order/x`，`/(marketing)/pricing` → `/pricing`。
 *              前导斜杠形态保持不变，无分组段时原样返回（含根路径与空串）。
 */
export const stripGroupSegments = (pathStr: string): string => {
  if (pathStr === '' || !pathStr.includes('(')) return pathStr

  const hasLeadingSlash = pathStr.startsWith('/')
  const segments = pathStr
    .split('/')
    .filter(Boolean)
    .filter(segment => !isGroupSegment(segment))

  if (segments.length === 0) return hasLeadingSlash ? '/' : ''
  return `${hasLeadingSlash ? '/' : ''}${segments.join('/')}`
}

/**
 * 提取路径中的分组链（按出现顺序，去掉外层括号）
 * @description `/(marketing)/(legal)/terms` → `['marketing', 'legal']`。
 *              供路由对象携带分组归属，便于建树时合成分组节点。
 */
export const extractGroupChain = (pathStr: string): string[] =>
  pathStr
    .split('/')
    .filter(Boolean)
    .filter(isGroupSegment)
    .map(segment => segment.slice(1, -1))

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
