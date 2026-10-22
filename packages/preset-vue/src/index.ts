/**
 * Vue 增强包预设
 * @description 导出可直接传给主插件 `preset` 配置项的函数：把路由元信息渲染成
 *              vue-router 官方「类型化路由」所需的 `RouteNamedMap` 模块增强。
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

/** 对外语法 `[id]` → vue-router 的 `:id` */
const toColonPath = (path: string): string =>
  path.replace(/\[([^[\]]+)\]/g, ':$1')

/** 渲染参数对象类型；无参数时用 Record<never, never> 表示空对象 */
const renderParams = (params: Record<string, string>): string => {
  const entries = Object.entries(params)
  if (entries.length === 0) return 'Record<never, never>'
  return `{ ${entries
    .map(([name, type]) => `${JSON.stringify(name)}: ${type}`)
    .join('; ')} }`
}

/** 渲染单条 RouteRecordInfo 五元组 */
const renderRecordInfo = (
  name: string,
  path: string,
  params: Record<string, string>
): string => {
  const paramType = renderParams(params)
  return `  ${JSON.stringify(name)}: RouteRecordInfo<${JSON.stringify(
    name
  )}, ${JSON.stringify(path)}, ${paramType}, ${paramType}>`
}

/** 渲染生成件内容 */
const renderTypes = (meta: RouteMeta): string => {
  const records = Object.entries(meta.names).map(([name, path]) =>
    renderRecordInfo(name, toColonPath(path), meta.patterns[path] ?? {})
  )

  return `\
// 该文件由 @onoxm/auto-router-preset-vue 生成，请勿手动修改。
import type { RouteRecordInfo } from 'vue-router'

export interface RouteNamedMap {
${records.join('\n')}
}

declare module 'vue-router' {
  interface TypesConfig {
    RouteNamedMap: RouteNamedMap
  }
}

export {}
`
}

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
