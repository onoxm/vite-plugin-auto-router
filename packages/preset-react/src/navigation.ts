/**
 * 运行时入口：类型安全导航
 * @description 从 `@onoxm/auto-router-preset-react/navigation` 导入。单独成入口是为了把
 *              React / react-router / 虚拟模块的求值隔离在浏览器侧，入口 `.` 保持
 *              纯 Node 可加载。
 */

export { Link, Navigate, useNavigate } from './link'
export type {
  LinkProps,
  NavigateProps,
  RouteLocationObject,
  RouteNameTarget,
  RouteNavigateFunction,
  RoutePathTarget,
  To
} from './link'
export { resolveTarget } from './resolve-target'
export type {
  ResolvedTarget,
  RouteQuery,
  RouteTargetLike
} from './resolve-target'
export { useParams } from './use-params'
