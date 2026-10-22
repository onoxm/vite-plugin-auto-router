/**
 * React 增强包预设
 * @description 导出可直接传给主插件 `preset` 配置项的函数：把路由元信息渲染成
 *              `onoxm-auto-router.d.ts`，通过模块增强收窄 `RouteRegistry`。
 *              只 `import type` 主包契约，不引入主包运行时。
 */

import type { Preset, RouteMeta } from '@onoxm/vite-plugin-auto-router/preset'

/** 类型生成件文件名（带 `onoxm-` 前缀，避免与用户手写的同名文件冲突） */
const ROUTES_TYPES_FILE = 'onoxm-auto-router.d.ts'

/**
 * 生成件路径
 * @description 落在 `typesDir`（`vite-env.d.ts` 所在目录，Vite 模板为 `src`）
 *              下 —— 该目录必然在 `tsconfig.include` 内，因此无需任何
 *              `/// <reference path>` 即可被 TypeScript 看到；`typesDir` 为空串
 *              时落在项目根。
 */
const resolveTypesPath = (typesDir: string): string =>
  typesDir ? `${typesDir}/${ROUTES_TYPES_FILE}` : ROUTES_TYPES_FILE

/**
 * 路由注册表（兜底）
 * @description 生成件尚未产出时退化为宽类型 —— 消费方不会报错，只是没有补全；
 *              生成后由 `onoxm-auto-router.d.ts` 做接口合并自动收窄。
 */
export interface RouteRegistry {
  /** 所有可导航路径（对外语法 `[id]`） */
  paths: string
  /** 路径模式 → 参数名 → 参数类型 */
  patterns: Record<string, Record<string, string>>
  /** 所有路由名 */
  names: string
}

/** 模板字面量里的静态段转义 */
const escapeTemplate = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')

/**
 * 渲染单个路径的类型字面量
 * @description 含动态段时用模板字面量（`/order/${string}`），否则用普通字符串字面量。
 */
const renderPathType = (path: string): string => {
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
const renderUnion = (values: string[]): string =>
  values.length === 0
    ? 'never'
    : values.map(value => JSON.stringify(value)).join(' | ')

/** 渲染路径联合（动态段用模板字面量） */
const renderPathUnion = (paths: string[]): string =>
  paths.length === 0 ? 'never' : paths.map(renderPathType).join(' | ')

/** 渲染参数对象类型 */
const renderParams = (params: Record<string, string>): string => {
  const entries = Object.entries(params)
  if (entries.length === 0) return '{}'
  return `{ ${entries
    .map(([name, type]) => `${JSON.stringify(name)}: ${type}`)
    .join('; ')} }`
}

/** 渲染 patterns：路径模式 → 参数映射 */
const renderPatterns = (meta: RouteMeta): string => {
  const entries = Object.entries(meta.patterns)
  if (entries.length === 0) return '{}'
  const lines = entries.map(
    ([path, params]) => `      ${JSON.stringify(path)}: ${renderParams(params)}`
  )
  return `{\n${lines.join('\n')}\n    }`
}

/** 渲染生成件内容 */
const renderTypes = (meta: RouteMeta): string => `\
// 该文件由 @onoxm/auto-router-preset-react 生成，请勿手动修改。
declare module '@onoxm/auto-router-preset-react' {
  interface RouteRegistry {
    paths: ${renderPathUnion(meta.paths)}
    patterns: ${renderPatterns(meta)}
    names: ${renderUnion(Object.keys(meta.names))}
  }
}

export {}
`

/**
 * 预设函数
 * @description 直接传给主插件的 `preset` 配置项：`preset: preset`，也可与其他
 *              条目并列（如 `preset: [preset, log.tree]`）。不做成工厂函数 ——
 *              忘记调用 `()` 时 preset runner 会把它当成一个不产出任何文件的
 *              preset 静默跳过，排查成本远高于省下的一对括号。
 *              在路由元信息变化时产出 `typesDir` 下的 `onoxm-auto-router.d.ts`（与
 *              `vite-env.d.ts` 同目录），TypeScript 直接可见，无需注入 reference。
 *              用户设置 `injectTypes: false` 只是关闭插件对 env 文件的改写，
 *              生成件本身仍会写入。
 */
export const preset: Preset = ({ meta, typesDir }) => ({
  files: [{ path: resolveTypesPath(typesDir), content: renderTypes(meta) }]
})
