/**
 * 导航目标解析（Vue）
 * @description 与 React 侧共用同一套对外语法，但解析策略按 vue-router 的原生能力
 *              裁剪 —— 原生已经支持 `{ name, params }`，所以：
 *
 *              - 字符串原样透传
 *              - 原生对象（`{ path: '/user/42' }`、显式 `{ name: 'detail' }`）原样透传
 *              - 只有**项目自己的 `[id]` 路径模式**需要把 `params` 填进去
 *              - 派生名（默认等于路径）在运行时并没有真实的路由名（Vue adapter 只
 *                为显式 `name` 生成 name 字段），因此用生成期元信息换算成具体路径
 *
 *              解析结果仍是 vue-router 的 `RouteLocationRaw` 形态：只把 `path` 换成
 *              具体值，`query` / `hash` / `replace` / `state` 全部原样保留，交给原生
 *              `RouterLink` / `router.push` 处理。
 */

import type { RouteMeta } from '@onoxm/vite-plugin-auto-router/preset'

const DYNAMIC_SEGMENT = /\[([^[\]]+)\]/g

/** 带路径模式或路由名的对象目标 */
export interface RouteTargetObject {
  /** 对外语法路径模式，可含 `[id]` */
  path?: string
  /** 路由名 */
  name?: string | symbol
  /** 动态段取值 */
  params?: Record<string, unknown>
  [key: string]: unknown
}

/** resolver 接受的全部输入（类型层在 `link.ts` 里进一步收窄） */
export type RouteTargetLike = string | RouteTargetObject

/** 解析结果：仍是 vue-router 能直接消费的字符串或对象 */
export type ResolvedTarget = string | RouteTargetObject

/** 把 `[id]` 逐个替换成真实值 */
const fillParams = (pattern: string, params: Record<string, unknown>): string =>
  pattern.replace(DYNAMIC_SEGMENT, (_, key: string) => {
    const value = params[key]
    if (value === undefined || value === null) {
      throw new Error(
        `[onoxm] Missing param "${key}" for route pattern "${pattern}".`
      )
    }
    return encodeURIComponent(String(value))
  })

/**
 * 解析导航目标
 * @description `meta` 只用于「派生名 → 路径模式」的换算；显式配置的 name 与其
 *              路径模式不相等，因此原样交给 vue-router（运行时确实存在该名字）。
 */
export function resolveTarget(
  to: RouteTargetLike,
  meta: RouteMeta
): ResolvedTarget {
  if (typeof to !== 'object' || to === null) return to

  const params = (to.params ?? {}) as Record<string, unknown>

  if (typeof to.path === 'string') {
    // 不含 `[id]` 的路径是原生写法，vue-router 自己处理
    if (!to.path.includes('[')) return to
    const { params: _params, ...rest } = to
    return { ...rest, path: fillParams(to.path, params) }
  }

  if (typeof to.name === 'string') {
    const pattern = meta.names[to.name]
    // 未知名字或显式名：交给 vue-router，沿用其原生报错
    if (!pattern || to.name !== pattern) return to
    // 派生名：compile 成具体路径，避免「运行时没有这个 name」的报错
    const { name: _name, params: _nameParams, ...rest } = to
    return { ...rest, path: fillParams(pattern, params) }
  }

  return to
}
