/**
 * 虚拟模块类型声明（**镜像**）
 * @description 声明 virtual:onoxm-auto-router/react 和 virtual:onoxm-auto-router/vue 模块，
 *              使 TypeScript 能正确解析虚拟模块导入并提供类型提示。
 *
 *              这份文件不再有「自己的一份 PageConfig 文本」：类型内容的唯一来源是
 *              `src/core/page-config-type.ts` 的常量 —— 构建时由
 *              `scripts/dts-postprocess.ts` 的 `renderVirtualDts()` 渲染出
 *              `dist/src/virtual.d.ts`（这才是随包发布、被 `exports['./virtual']` 指向的文件）。
 *              本文件只是该渲染结果在仓库内的镜像，用于**未构建**时也能让 tsc / IDE 解析虚拟模块；
 *              两者是否一致由 packages/test 的 dts-postprocess 用例断言。
 *              ⚠️ 改类型请改 `src/core/page-config-type.ts`，再同步本文件（漏改会被用例拦住）。
 */

declare module 'virtual:onoxm-auto-router/react' {
  import type { RouteObject } from 'react-router'

  export type PageConfig = Partial<
    Omit<
      RouteObject,
      'Component' | 'element' | 'children' | 'lazy' | 'index'
    > & {
      /**
       * @deprecated `'wrap'` is superseded by a directory-level `__layout__`
       * file (`__layout__.tsx` / `__layout__.vue`). It keeps working unchanged
       * in 0.11.x–0.12.x and is planned for removal after 0.12.0. `'single'` is still valid.
       */
      type?: 'single' | 'wrap'
      /**
       * Treat this page as an index child of its own path.
       * @description Emitted as `{ path, children: [{ index: true, element }] }` instead of
       * a plain `{ path, element }`. Only meaningful for a **leaf** page — a page that already
       * has child routes is split regardless. Setting it in a `__layout__.config.*` file or
       * alongside `type: 'wrap'` throws.
       */
      asIndex?: boolean
      /**
       * Unique route name.
       * @description Defaults to the resolved path (e.g. `/order/[id]`). Must be a non-empty
       * string and unique across **all** routes — duplicates (including a name colliding with
       * another route's derived path) throw at generation time.
       */
      name?: string
    }
  >

  export type RouteConfig = PageConfig

  export const defineConfig: (config: PageConfig) => PageConfig
  export const routes: RouteObject[]
}

declare module 'virtual:onoxm-auto-router/vue' {
  import type { RouteRecordRaw } from 'vue-router'

  export type PageConfig = Partial<
    Omit<RouteRecordRaw, 'component' | 'children'> & {
      /**
       * @deprecated `'wrap'` is superseded by a directory-level `__layout__`
       * file (`__layout__.tsx` / `__layout__.vue`). It keeps working unchanged
       * in 0.11.x–0.12.x and is planned for removal after 0.12.0. `'single'` is still valid.
       */
      type?: 'single' | 'wrap'
      /**
       * Treat this page as an index child of its own path.
       * @description Emitted as `{ path, children: [{ path: '', component }] }` instead of
       * a plain `{ path, component }`. Only meaningful for a **leaf** page — a page that already
       * has child routes is split regardless. Setting it in a `__layout__.config.*` file or
       * alongside `type: 'wrap'` throws.
       */
      asIndex?: boolean
      /**
       * Unique route name.
       * @description Defaults to the resolved path (e.g. `/order/[id]`). Must be a non-empty
       * string and unique across **all** routes — duplicates (including a name colliding with
       * another route's derived path) throw at generation time.
       */
      name?: string
    }
  >

  export type RouteConfig = PageConfig

  export const defineConfig: (config: PageConfig) => PageConfig
  export const routes: RouteRecordRaw[]
}
