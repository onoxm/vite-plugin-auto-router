/**
 * preset 类型生成件渲染
 * @description React / Vue 增强包的 `preset.ts` 共用同一套类型文件渲染逻辑；
 *              框架差异（额外路由映射、参数是否允许 `number`）通过参数表达。
 *              该模块只在 Vite 配置 / 构建进程运行，不进入浏览器运行时。
 */

import type { RouteMeta } from './preset'

/** 类型生成件文件名（带 `onoxm-` 前缀，避免与用户手写的同名文件冲突） */
export const ROUTES_TYPES_FILE = 'onoxm-auto-router.d.ts'

/**
 * 生成件路径
 * @description 落在 `typesDir`（`vite-env.d.ts` 所在目录，Vite 模板为 `src`）
 *              下 —— 该目录必然在 `tsconfig.include` 内，因此无需任何
 *              `/// <reference path>` 即可被 TypeScript 看到；`typesDir` 为空串
 *              时落在项目根。
 */
export const resolveTypesPath = (typesDir: string): string =>
  typesDir ? `${typesDir}/${ROUTES_TYPES_FILE}` : ROUTES_TYPES_FILE

/** 模板字面量里的静态段转义 */
const escapeTemplate = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')

/**
 * 渲染单个路径的类型字面量
 * @description 含动态段时用模板字面量（`/order/${string}`），否则用普通字符串字面量。
 */
export const renderPathType = (path: string): string => {
  if (!path.includes('[')) return JSON.stringify(path)
  const rendered = path
    .split(/(\[[^[\]]+\])/)
    .map(segment =>
      segment.startsWith('[') ? '${string}' : escapeTemplate(segment)
    )
    .join('')
  return `\`${rendered}\``
}

/** 渲染字符串字面量联合；空集合收敛为 never */
export const renderUnion = (values: string[]): string =>
  values.length === 0
    ? 'never'
    : values.map(value => JSON.stringify(value)).join(' | ')

/** 渲染路径联合（动态段用模板字面量） */
export const renderPathUnion = (paths: string[]): string =>
  paths.length === 0 ? 'never' : paths.map(renderPathType).join(' | ')

export interface RenderParamsOptions {
  /**
   * 空参数对象的渲染结果
   * @description vue-router 的 `RouteRecordInfo` 要求 `Record<never, never>`
   *              表示「该路由没有参数」，而 `patterns` 里用 `{}` 即可
   */
  empty?: string
  /** 是否允许 `number`（Vue 的原始 params；React 归一化后是纯字符串） */
  allowNumber?: boolean
}

/** 渲染参数对象类型 */
export const renderParams = (
  params: Record<string, string>,
  options: RenderParamsOptions = {}
): string => {
  const { empty = '{}', allowNumber = false } = options
  const entries = Object.entries(params)
  if (entries.length === 0) return empty
  return `{ ${entries
    .map(
      ([name, type]) =>
        `${JSON.stringify(name)}: ${allowNumber ? `${type} | number` : type}`
    )
    .join('; ')} }`
}

/** 渲染 patterns：路径模式 → 参数映射 */
export const renderPatterns = (meta: RouteMeta): string => {
  const entries = Object.entries(meta.patterns)
  if (entries.length === 0) return '{}'
  const lines = entries.map(
    ([path, params]) => `      ${JSON.stringify(path)}: ${renderParams(params)}`
  )
  return `{\n${lines.join('\n')}\n    }`
}

/** 渲染 `RouteRegistry` 模块增强 */
export const renderRouteRegistry = (
  meta: RouteMeta,
  moduleSpecifier: string
): string => `declare module '${moduleSpecifier}' {
  interface RouteRegistry {
    paths: ${renderPathUnion(meta.paths)}
    patterns: ${renderPatterns(meta)}
    names: ${renderUnion(Object.keys(meta.names))}
  }
}`
