/**
 * 类型安全导航（Vue）
 * @description 在 vue-router 原生 `RouterLink` / `router.push` 外面套一层薄壳：
 *              `to` 额外支持项目自己的 `[id]` 路径模式 + `params`，其余行为完全
 *              透传 —— 所有 props / class / `custom` 插槽 / `replace` / `state`
 *              都原样交给原生组件，因此不会改变 vue-router 的体验。
 *
 *              与 React 侧的差异是刻意的：vue-router 原生就支持 `{ name, params }`，
 *              只有「派生名」（默认等于路径）在运行时没有真实 name 字段，需要借
 *              主包的 `virtual:onoxm-auto-router/meta` 换算成具体路径；显式配置的
 *              名字与路径模式不相等，直接透传给原生解析。
 *
 *              该模块只在 `/vue` 子路径导出：包根入口必须保持 Node 安全，
 *              否则 `vite.config.ts` 里的 `import { preset }` 会连 vue-router 一起加载。
 */

import {
  defineComponent,
  h,
  type AnchorHTMLAttributes,
  type PropType
} from 'vue'
import {
  RouterLink,
  useRouter,
  type NavigationFailure,
  type RouteLocationRaw,
  type RouterLinkProps
} from 'vue-router'
import meta from 'virtual:onoxm-auto-router/meta'
import type { RouteRegistry } from './index'
import { resolveTarget, type RouteTargetLike } from './resolve-target'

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

/**
 * 参数对象的形状
 * @description 无动态段的路由不强制传 `params`；生成件缺失时（`PatternMap` 退化为
 *              `Record<string, Record<string, string>>`）同样放宽为可选。取值允许
 *              `string | number`，与 vue-router 的 `paramsRaw` 一致（运行时统一
 *              `String()` 后编码）。
 */
type ParamsOf<P> = string extends keyof P
  ? { params?: Record<string, string | number> }
  : keyof P extends never
    ? { params?: Record<string, never> }
    : { params: { [K in keyof P]: P[K] | number } }

/**
 * `{ path: '/user/[id]', params }` 形态
 * @description `path` 提示为已知路径模式，`params` 的键由生成件推导 —— 写
 *              `/user/[id]` 却传错键名会报错。注意它与原生 `RouteLocationAsPath`
 *              并存：后者本来就接受任意字符串，因此漏传 `params` 不会被类型层拦住
 *              （vue-router 自身也把 `params` 视为可选），运行时由 `resolveTarget`
 *              抛错。运行时拼出来的路径请用字符串形态或原生 `{ path: '/user/42' }`。
 */
export type RoutePathTarget = {
  [P in keyof PatternMap & string]: {
    path: P
  } & ParamsOf<PatternMap[P]>
}[keyof PatternMap & string]

/**
 * 导航目标
 * @description 原生 `RouteLocationRaw` 已经在 `RouteNamedMap` 存在时收窄了
 *              `{ name, params }` 的形状，这里只补上项目自己的 `[id]` 路径形态；
 *              字符串与其它原生对象继续沿用 vue-router 的类型。
 */
export type To = RouteLocationRaw | RoutePathTarget

/**
 * 原生 `RouterLink` 的 props（按 `custom` 分支）
 * @description 与 vue-router 内部的 `RouterLinkPropsTyped` 同构：`custom` 为 true
 *              时不渲染 `<a>`，因此不叠加锚点属性；否则附带 `<a>` 的 DOM 属性。
 *              这样模板里的 `active-class`、`exact-active-class`、`aria-current-value`
 *              等原生属性都能获得补全，而不是退化成 attrs。
 */
type NativeLinkProps<Custom extends boolean | undefined> = Custom extends true
  ? Omit<RouterLinkProps, 'to' | 'custom'> & { custom: true }
  : Omit<RouterLinkProps, 'to' | 'custom'> & {
      custom?: false | undefined
    } & Omit<AnchorHTMLAttributes, 'href'>

/** `Link` 的对外 props：`to` 换成带类型的版本，其余与原生一致 */
export type LinkProps<
  Custom extends boolean | undefined = boolean | undefined
> = NativeLinkProps<Custom> & { to: To }

/**
 * 组件类型
 * @description 沿 vue-router 自身的写法声明 `$props` / `$slots`，让模板获得与原生
 *              `RouterLink` 一致的 props 补全与 `v-slot` 槽位类型。`$slots` 直接
 *              借用原生组件，避免手写后与上游版本漂移。
 */
interface OnoRouterLink {
  new <Custom extends boolean | undefined = boolean | undefined>(): {
    $props: LinkProps<Custom>
    $slots: InstanceType<typeof RouterLink>['$slots']
  }
}

/**
 * 组件本体
 * @description 只替换 `to`，其余全部透传：
 *              - `inheritAttrs: false` 且手动展开 `attrs`，避免属性重复落到根节点
 *              - 原样转发 `slots`，`custom` / `v-slot="{ href, navigate }"` 等
 *                原生用法不受影响
 */
const LinkImpl = defineComponent({
  name: 'OnoRouterLink',
  inheritAttrs: false,
  props: {
    to: {
      type: [String, Object] as PropType<To>,
      required: true
    }
  },
  setup(props, { attrs, slots }) {
    return () =>
      h(
        RouterLink,
        {
          ...attrs,
          to: resolveTarget(
            props.to as RouteTargetLike,
            meta
          ) as RouteLocationRaw
        },
        slots
      )
  }
})

/** 对外组件；运行时仍是上面的实现，类型断言只用于补齐 `$props` / `$slots` */
export const Link = LinkImpl as unknown as OnoRouterLink

/**
 * `navigate` 的类型
 * @description 与 React 侧同形：保留 `(delta: number)` 重载表示浏览历史前进/后退
 *              （对应 `router.go`），目标形态的调用返回 vue-router 原生的 Promise。
 */
export interface RouteNavigateFunction {
  (to: To): Promise<NavigationFailure | void | undefined>
  (delta: number): void
}

/** 类型安全的 `useNavigate`；底层就是 `router.push` / `router.go` */
export const useNavigate = (): RouteNavigateFunction => {
  const router = useRouter()
  return ((to: To | number) => {
    if (typeof to === 'number') {
      router.go(to)
      return
    }
    return router.push(
      resolveTarget(to as RouteTargetLike, meta) as RouteLocationRaw
    )
  }) as RouteNavigateFunction
}
