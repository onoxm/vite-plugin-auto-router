/**
 * 当前路由参数（Vue）
 * @description 运行时零逻辑：直接转交 `useRoute().params` —— 它本身就是当前匹配
 *              链上的真实参数（vue-router 已把父子路由的 params 合并好），
 *              本层不重新解析 URL，避免与路由器的匹配结果不一致。
 *
 *              这一层只做**类型收窄**：`useRoute()` 不传泛型时，`params` 是全部
 *              路由参数的并集（`RouteParamsGeneric`），取具体键会报错。传入路径
 *              模式后即可拿到精确的参数对象 —— 键名写错、多写都会编译报错。
 *
 *              与 React 侧的差异只有默认返回类型：React 用原生的
 *              `Readonly<Params>`，这里用 vue-router 的 `RouteParamsGeneric`
 *              （值允许 `string[]`，与原生 `route.params` 一致）。
 */

import { useRoute, type RouteParamsGeneric } from 'vue-router'
import type { RouteRegistry } from './index'

/**
 * 读取注册表字段并给出「未生成」时的回退
 * @description 与 `link.ts` 同一套规则：生成件尚未产出时退化为宽类型，
 *              保证首次构建前也能编译。
 */
type RegistryField<K extends string, Wide> = K extends keyof RouteRegistry
  ? RouteRegistry[K]
  : Wide

type PatternMap = RegistryField<
  'patterns',
  Record<string, Record<string, string>>
>

/**
 * 返回类型
 * @description 不传模式时与 `useRoute().params` 的原生类型一致；传模式时收窄为
 *              该模式的参数对象（归一化后的值，纯字符串）。
 */
type CurrentParams<P extends keyof PatternMap & string> = [P] extends [never]
  ? RouteParamsGeneric
  : PatternMap[P]

/**
 * 类型安全的 `useParams`
 * @description 用法：`useParams<'/user/[id]'>()` → `{ id: string }`。
 *              模式与生成件 `patterns` 的键同源（含 `[id]` 的原始写法），因此
 *              两侧语法一致；返回的是 `route.params` 本身，仍随路由变化响应。
 * @example
 * const { userId } = useParams<'/user/[userId]'>()
 */
export function useParams<
  P extends keyof PatternMap & string = never
>(): CurrentParams<P> {
  return useRoute().params as unknown as CurrentParams<P>
}
