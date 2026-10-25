/**
 * 虚拟模块声明（仓库内 typecheck 用）
 * @description `virtual:onoxm-auto-router/meta` 由主插件在主包内提供，这里只镜像
 *              运行时数据形状。生成件（`dist/src/*.d.ts`）不会引用该模块，
 *              因此用户项目不需要额外声明。
 */

declare module 'virtual:onoxm-auto-router/meta' {
  export interface RouteMetaSnapshot {
    /** 可导航路径模式列表（对外语法 `[id]`） */
    paths: string[]
    /** 路径模式 → 参数名 → 参数类型 */
    patterns: Record<string, Record<string, string>>
    /** 路由名 → 路径模式 */
    names: Record<string, string>
  }

  export const paths: string[]
  export const patterns: Record<string, Record<string, string>>
  export const names: Record<string, string>

  const meta: RouteMetaSnapshot
  export default meta
}
