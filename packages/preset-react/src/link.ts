/**
 * 类型安全导航（React）
 * @description 在 react-router 原生 `NavLink` / `Navigate` / `useNavigate` 外面套一层：
 *              `to` 支持项目自己的路径与路由名，`params` 由生成件 `RouteRegistry`
 *              推导，运行时再由主包的 `virtual:onoxm-auto-router/meta` 把 `[id]`
 *              替换成真实值。
 *
 *              为什么 `Link` 基于 `NavLink`：react-router 的 `NavLink` 是 `Link` 的
 *              超集（多出 `end`、`caseSensitive`、`className` / `style` 函数与
 *              `children` 渲染函数），这里不额外导出 `NavLink`，而是把这些能力直接
 *              并入 `Link`，保持「一个组件」的心智。
 *
 *              为什么数据走虚拟模块：npm 包无法静态 import 用户项目里生成的
 *              `.d.ts` / `.meta.js`，主包已在 dev 与 build 共用的 resolveId/load
 *              通道里暴露同一份元信息，这里零配置直接消费即可。
 *
 *              该模块只在 `/navigation` 子路径导出：入口 `.` 必须保持 Node 安全，
 *              否则 `vite.config.ts` 里的 `import { preset }` 会连 React 一起加载。
 */

import { createElement, useMemo, type FunctionComponent } from 'react'
import {
  NavLink as RouterNavLink,
  Navigate as RouterNavigate,
  useNavigate as useRouterNavigate,
  type NavLinkProps as RouterNavLinkProps,
  type NavigateOptions,
  type NavigateProps as RouterNavigateProps
} from 'react-router'
import meta from 'virtual:onoxm-auto-router/meta'
import type { RouteRegistry } from './index'
import { resolveTarget, type RouteQuery } from './resolve-target'

/**
 * 读取注册表字段并给出「未生成」时的回退
 * @description 入口里的 `RouteRegistry` 是空接口，生成件才对它做接口合并；合并尚未
 *              发生时字段不存在，这里退化为宽类型，保证首次构建前也能编译。
 */
type RegistryField<K extends string, Wide> = K extends keyof RouteRegistry
  ? RouteRegistry[K]
  : Wide

type PatternMap = RegistryField<
  'patterns',
  Record<string, Record<string, string>>
>
type NameUnion = RegistryField<'names', string> & string

/**
 * 静态路径的字面量联合
 * @description 只保留没有动态段的模式（`patterns` 里参数为空），用于字符串形态的
 *              路径补全。带 `[id]` 的模式会填到 `RoutePathTarget` 里：字符串形态
 *              没有 `params` 可填，列出来只会引导用户写出无法匹配的字面量。
 *              生成件缺失时退化为 `never`，此时不提供补全、也不限制任意字符串。
 */
type StaticPathUnion = {
  [P in keyof PatternMap & string]: keyof PatternMap[P] extends never
    ? P
    : never
}[keyof PatternMap & string]

/**
 * 参数对象的形状
 * @description 无动态段的路由不强制传 `params`；生成件缺失时（`PatternMap` 退化为
 *              `Record<string, Record<string, string>>`）同样放宽为可选，避免首次
 *              构建前所有 name 目标都报「缺少 params」。
 */
type ParamsOf<P> = string extends keyof P
  ? { params?: Record<string, string | number> }
  : keyof P extends never
    ? { params?: Record<string, never> }
    : { params: P }

/** 原生对象形态：原样交给 react-router */
export type RouteLocationObject = Partial<{
  pathname: string
  search: string
  hash: string
}>

/**
 * `{ path, params }` 形态
 * @description `path` 收窄为已知路径模式，`params` 由生成件推导 —— 写 `/lib/[id]`
 *              却漏传 `id` 会直接报错。运行时拼出来的路径请用字符串形态（`to: string`）
 *              或原生 `{ pathname, search, hash }` 形态。
 */
export type RoutePathTarget = {
  [P in keyof PatternMap & string]: {
    path: P
    query?: RouteQuery
    hash?: string
  } & ParamsOf<PatternMap[P]>
}[keyof PatternMap & string]

/**
 * `{ name, params }` 形态
 * @description 派生名（默认等于路径）能在 `patterns` 里查到，参数自动收窄；
 *              显式配置的 `name` 与路径无关，只能回退为宽参数类型。
 */
export type RouteNameTarget = {
  [N in NameUnion]: {
    name: N
    query?: RouteQuery
    hash?: string
  } & (N extends keyof PatternMap
    ? ParamsOf<PatternMap[N]>
    : { params?: Record<string, string | number> })
}[NameUnion]

/**
 * 导航目标
 * @description
 * - 字符串形态同时给出「静态路径补全」与「任意字符串」：`StaticPathUnion` 提供
 *   候选，`string & {}`（而不是裸 `string`）保留这些字面量 —— 裸 `string` 会在
 *   联合里被 TypeScript 归并掉，编辑器就不再提示任何路径。
 * - 运行时拼出来的路径（搜索结果、后端返回的链接、外部地址）仍然直接传入即可。
 * - 带动态段的目标请用 `{ path, params }` 或 `{ name, params }` 形态。
 */
export type To =
  | StaticPathUnion
  | (string & {})
  | RouteLocationObject
  | RoutePathTarget
  | RouteNameTarget

/**
 * `Link` 的属性
 * @description 直接继承 `NavLinkProps`：`to` 换成带类型的版本，其余（`end`、
 *              `caseSensitive`、`className` / `style` 函数、`children` 渲染函数、
 *              `replace`、`state` 等）与原生完全一致。
 */
export type LinkProps = Omit<RouterNavLinkProps, 'to'> & { to: To }

/**
 * 组件本体
 * @description 用 `createElement` 而非 JSX，避免给 `.ts` 文件引入 JSX 配置依赖。
 *              基于 `NavLink` 渲染，因此 `active` class、`aria-current="page"` 与
 *              `isActive` / `isPending` 渲染属性都随原生行为一起生效。
 */
export const Link: FunctionComponent<LinkProps> = ({ to, ...rest }) =>
  createElement(RouterNavLink, { ...rest, to: resolveTarget(to, meta) })

/** `Navigate` 的属性：`to` 换成带类型的版本，其余与原生一致 */
export type NavigateProps = Omit<RouterNavigateProps, 'to'> & { to: To }

/**
 * 类型安全的 `Navigate`
 * @description 声明式重定向，`replace` / `state` / `relative` 原样透传；
 *              仍然保留 `to` 的 `[id]` 模式与路由名换算能力。
 */
export const Navigate: FunctionComponent<NavigateProps> = ({ to, ...rest }) =>
  createElement(RouterNavigate, { ...rest, to: resolveTarget(to, meta) })

/**
 * `navigate` 的类型
 * @description 保留 react-router 的 `(delta: number)` 重载 —— 浏览器前进/后退
 *              与「跳到某条路由」是两种完全不同的调用，混在一起会丢掉检查。
 */
export interface RouteNavigateFunction {
  (to: To, options?: NavigateOptions): void
  (delta: number): void
}

/** 类型安全的 `useNavigate`；依赖 react-router 的实例，`useMemo` 保持引用稳定 */
export const useNavigate = (): RouteNavigateFunction => {
  const navigate = useRouterNavigate()
  return useMemo<RouteNavigateFunction>(
    () =>
      ((to: To | number, options?: NavigateOptions) => {
        if (typeof to === 'number') {
          navigate(to)
          return
        }
        navigate(resolveTarget(to, meta), options)
      }) as RouteNavigateFunction,
    [navigate]
  )
}
