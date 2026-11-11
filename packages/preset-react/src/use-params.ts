/**
 * 当前路由参数（React）
 * @description 运行时零逻辑：直接转交 react-router 的 `useParams()` —— 它返回的
 *              就是当前匹配链上的真实参数，由路由库自己决定（含父路由参数、
 *              参数优先级），本层不重新解析 URL，避免与路由器的匹配结果不一致。
 *
 *              这一层只做**类型收窄**：原生 `useParams()` 的返回是
 *              `Readonly<Params>`（字符串索引，值一律 `string | undefined`），
 *              与生成件里的 `patterns` 毫无关系。传入路径模式后即可拿到精确的
 *              参数对象 —— 键名写错、多写都会编译报错。
 *
 *              为什么用显式泛型而不是自动推导：类型系统看不到运行中的 location，
 *              无法由「当前 URL」反推出模式。唯一替代是让用户在页面配置里声明
 *              参数 schema、由生成件把它绑到组件上，那要改页面配置格式，
 *              代价大于收益。
 */

import { useParams as useRouterParams, type Params } from 'react-router'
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
 * @description 不传模式时与 react-router 原生完全同型（可直接替换、既有代码
 *              不受影响）；传模式时收窄为该模式的参数对象，值类型取自生成件
 *              （路径参数运行时就是字符串）。
 */
type CurrentParams<P extends keyof PatternMap & string> = [P] extends [never]
  ? Readonly<Params>
  : PatternMap[P]

/**
 * 类型安全的 `useParams`
 * @description 用法：`useParams<'/user/[id]'>()` → `{ id: string }`。
 *              模式与生成件 `patterns` 的键同源（含 `[id]` 的原始写法）。
 * @example
 * const { id } = useParams<'/lib/[id]'>()
 */
export function useParams<
  P extends keyof PatternMap & string = never
>(): CurrentParams<P> {
  return useRouterParams() as unknown as CurrentParams<P>
}
