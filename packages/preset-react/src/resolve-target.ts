/**
 * 对象形态 `to` 的运行时解析
 * @description 纯函数，不依赖 React / react-router —— 便于单测，也保证解析器与
 *              生成期类型取自同一份 `RouteMeta`（`patterns` / `names`）。
 *
 *              支持的形态：
 *              - 字符串：原样透传
 *              - `{ pathname, search, hash }`：react-router 原生对象，原样透传
 *              - `{ path, params }`：把 `path` 里的 `[id]` 替换为 `params.id`
 *              - `{ name, params }`：经 `names` 找到路径模式后同上
 */

import type { RouteMeta } from '@onoxm/vite-plugin-auto-router/preset'

/** query 值；`null` / `undefined` 会被忽略 */
export type RouteQuery = Record<
  string,
  string | number | boolean | null | undefined
>

/** `{ path, params }` 形态 */
export interface RoutePathTargetLike {
  path: string
  params?: Record<string, unknown>
  query?: RouteQuery
  hash?: string
}

/** `{ name, params }` 形态 */
export interface RouteNameTargetLike {
  name: string
  params?: Record<string, unknown>
  query?: RouteQuery
  hash?: string
}

/** resolver 接受的全部输入（类型层在 `link.ts` 里进一步收窄） */
export type RouteTargetLike =
  | string
  | RoutePathTargetLike
  | RouteNameTargetLike
  | Partial<{ pathname: string; search: string; hash: string }>

/**
 * resolver 的产出
 * @description 只会是字符串或 react-router 的原生对象形态 —— `{ name }` 与
 *              `{ path, params }` 一律编译成字符串，因此调用方可以直接交给
 *              `Link` / `navigate`，不需要再断言。
 */
export type ResolvedTarget =
  | string
  | Partial<{ pathname: string; search: string; hash: string }>

/** 路径里的动态段：`[id]` */
const DYNAMIC_SEGMENT = /\[([^[\]]+)\]/g

/** 拼接 query；无有效值时返回空串 */
const buildQuery = (query?: RouteQuery): string => {
  if (!query) return ''
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue
    search.append(key, String(value))
  }
  const serialized = search.toString()
  return serialized ? `?${serialized}` : ''
}

/** 拼接 hash；缺省或已带 `#` 时不重复添加 */
const buildHash = (hash?: string): string => {
  if (!hash) return ''
  return hash.startsWith('#') ? hash : `#${hash}`
}

/**
 * 把对象形态编译成 react-router 可接受的字符串
 * @description 字符串与原生对象形态原样返回，保证「只加类型、不改写法」。
 */
export function resolveTarget(
  to: RouteTargetLike,
  meta: RouteMeta
): ResolvedTarget {
  if (typeof to === 'string') return to
  if ('pathname' in to || (!('path' in to) && !('name' in to))) return to

  let pattern: string | undefined
  if ('name' in to) {
    pattern = meta.names[to.name]
    if (!pattern) {
      throw new Error(`[onoxm] Unknown route name "${to.name}".`)
    }
  } else {
    pattern = to.path
  }

  const params = to.params ?? {}
  const pathname = pattern.replace(DYNAMIC_SEGMENT, (_, key: string) => {
    const value = params[key]
    if (value === undefined || value === null) {
      throw new Error(
        `[onoxm] Missing param "${key}" for route pattern "${pattern}".`
      )
    }
    return encodeURIComponent(String(value))
  })

  return `${pathname}${buildQuery(to.query)}${buildHash(to.hash)}`
}
