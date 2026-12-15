/**
 * 路由路径工具函数
 * @description 提供路由路径的解析、标准化、组件/配置文件名互转等纯函数工具
 */

import path from 'node:path'
import { replaceBasename, stripDirPrefix } from '../utils/path'
import type { FrameworkConfig, PageConfigBase } from './contracts'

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
 * 用显式扩展名列表查找配置文件的配对组件
 * @description `migrate-config` 与 `getCompPathFromConfig` 共用同一套命名规则：
 *              去掉配置后缀后，按候选组件扩展名依次探测。`exists` 由调用方提供，
 *              既可在内存文件集合上判断，也可落到真实文件系统，本函数保持纯函数。
 * @param configPath 配置文件路径（使用与候选组件相同的路径风格）
 * @returns 命中的组件路径；无匹配时返回 null
 */
export const findPairedComponentPath = (
  configPath: string,
  configExts: readonly string[],
  componentExts: readonly string[],
  exists: (componentPath: string) => boolean
): string | null => {
  const suffix = configExts.find(ext => configPath.endsWith(ext))
  if (!suffix) return null

  const base = configPath.slice(0, -suffix.length)
  for (const ext of componentExts) {
    const candidate = `${base}${ext}`
    if (exists(candidate)) return candidate
  }
  return null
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

/**
 * 配置文件所在目录（相对 pagesDir，带前导斜杠；pages 根为 `''`）
 * @description 与 `getRawPathFromConfig` 的区别：对 index 文件两者值相同，但对
 *              `order/x.config.ts` 这类非 index 文件，本函数返回的是**目录**
 *              （`/order`），而后者返回的是「目录 + 文件名」（`/order/x`）。
 *              布局挂载关心的是「文件物理上属于哪个目录」，故单独提供。
 */
export const getRawDirFromConfig = (
  configPath: string,
  pagesDir: string
): string => stripDirPrefix(getDirname(configPath), pagesDir)

/**
 * 列出某目录的全部祖先目录（由外到内，**含 pages 根 `''` 与目录自身**）
 * @description `'/order/(detail)'` → `['', '/order', '/order/(detail)']`。
 *              逐层布局查找依赖「由外到内」的顺序，故顺序在此固定下来。
 */
export const getAncestorDirs = (dir: string): string[] => {
  const result = ['']
  if (dir === '' || dir === '/') return result

  let current = ''
  for (const segment of dir.split('/').filter(Boolean)) {
    current += `/${segment}`
    result.push(current)
  }
  return result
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
// 路由布局（`+layout`，旧名 `__layout__` 已弃用）
// ============================================================================

/** 布局文件的规范保留名（仅本模块使用，故不导出） */
const LAYOUT_SEGMENT = '+layout'

/**
 * 旧版布局保留名
 * @deprecated 0.13 起弃用，计划在 1.0 移除；请改用 `+layout`
 */
const LEGACY_LAYOUT_SEGMENT = '__layout__'

/** 判断路径段是否为布局名（规范名或旧名） */
const isLayoutSegment = (segment: string): boolean =>
  segment === LAYOUT_SEGMENT || segment === LEGACY_LAYOUT_SEGMENT

/**
 * 判断文件名（可含扩展名，如 `+layout.tsx` / `+layout.config.ts` / `+layout.vue`，
 * 旧名 `__layout__.*` 同样识别）是否为布局文件
 * @description 以首个 `.` 之前的部分做整名比对，`my.__layout__.tsx` 这类前缀不同的名字不算。
 *              Vue adapter 的 `filterComponentFiles` 用它放行嵌套目录里的布局文件
 *              —— 该过滤只保留 `index.vue` 与顶层文件，否则嵌套布局会被静默丢弃。
 */
export const isLayoutFileName = (fileName: string): boolean =>
  isLayoutSegment(fileName.split('.')[0])

/** 判断文件名是否使用了已弃用的旧布局名 `__layout__`（用于弃用告警） */
export const isLegacyLayoutFileName = (fileName: string): boolean =>
  fileName.split('.')[0] === LEGACY_LAYOUT_SEGMENT

/** 判断原始路径是否为布局路径（最后一段是 `+layout` 或旧名 `__layout__`） */
export const isLayoutPath = (rawPath: string): boolean => {
  const segments = rawPath.split('/').filter(Boolean)
  return segments.length > 0 && isLayoutSegment(segments[segments.length - 1])
}

/**
 * 布局所在的目录（去掉末尾的布局段）
 * @description `/order/(detail)/+layout` → `/order/(detail)`；pages 根布局
 *              `/+layout` → `''`。分组段**保留**：布局按物理目录归属
 *              （`(detail)/+layout` 与 `detail/+layout` 是两个不同的布局），
 *              是否剥段交由容器构造阶段处理。
 */
export const getLayoutDir = (rawPath: string): string => {
  const segments = rawPath.split('/').filter(Boolean)
  if (segments.length === 0 || !isLayoutSegment(segments[segments.length - 1]))
    return rawPath
  return segments.length === 1 ? '' : `/${segments.slice(0, -1).join('/')}`
}

/**
 * 判断布局目录是否**完全不占 URL 段**（整条目录链都是分组段，如 `/(marketing)`）
 * @description 两类布局目录的织入路径完全不同：占段目录有目录名派生的 path，
 *              容器可以照常参与建树（按 path 前缀挂载子路由）；
 *              不占段目录没有任何 path 可用（分组段已在 `createBaseRoutes` 阶段被剥掉），
 *              容器只能在建树完成后按 `layoutChain` 归拢 —— 见 `wrapGroupLayouts`。
 *              pages 根目录（`''`）也算不占段，但它另有根容器语义，由调用方单独处理。
 */
export const isPathlessLayoutDir = (dir: string): boolean => {
  const segments = dir.split('/').filter(Boolean)
  return segments.length > 0 && segments.every(isGroupSegment)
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
    // 页面内联配置挂在页面自身 key 上（scanner 用 index 归一路径写入）
    const inlineConfig = pagesModule[page]
    let externalKey: string | null = null
    for (const ext of configExts) {
      const configKey = buildConfigFileName(page, ext, config, isTs)
      if (pagesModule[configKey]) {
        externalKey = configKey
        break
      }
    }

    // 并存不做优先级覆盖：两种写法同时出现说明用户不知道哪个生效，直接报错
    if (inlineConfig && externalKey) {
      throw new Error(
        `${page}: both an inline route config export and a separate config file (${externalKey}) were found.\n` +
          `  Remove one of them so the route configuration has a single source of truth.`
      )
    }

    // 内联配置没有真实配置文件，但下游（compPath / rawPath 派生）都以「规范配置路径」
    // 为基准，因此仍返回规范 key，只把配置内容换成页面内联的那份
    if (inlineConfig) {
      return [getConfigFileName(page, isTs, config, identifier), inlineConfig]
    }
    if (externalKey) return [externalKey, pagesModule[externalKey]]

    // 未找到配置文件，返回规范 key 与空配置
    const configKey = getConfigFileName(page, isTs, config, identifier)
    return [configKey, pagesModule[configKey] || {}]
  })
}
