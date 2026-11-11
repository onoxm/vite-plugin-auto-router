/**
 * 运行时入口：类型安全导航
 * @description 从 `@onoxm/auto-router-preset-vue/navigation` 导入。单独成入口是为了把
 *              vue / vue-router / 虚拟模块的求值隔离在浏览器侧，包根入口保持纯
 *              Node 可加载。
 */

export { Link, useNavigate } from './link'
export type {
  LinkProps,
  RouteNavigateFunction,
  RoutePathTarget,
  To
} from './link'
export { resolveTarget } from './resolve-target'
export type {
  ResolvedTarget,
  RouteTargetLike,
  RouteTargetObject
} from './resolve-target'
export { useParams } from './use-params'
