/**
 * 虚拟模块类型声明
 * @description 声明 virtual:onoxm-auto-router/react 和 virtual:onoxm-auto-router/vue 模块，
 *              使 TypeScript 能正确解析虚拟模块导入并提供类型提示
 */

declare module 'virtual:onoxm-auto-router/react' {
  import type { RouteObject } from 'react-router'

  export type PageConfig = Partial<
    Omit<RouteObject, 'Component' | 'element' | 'children' | 'lazy'> & {
      type?: 'single' | 'wrap'
    }
  >

  export const defineConfig: (config: PageConfig) => PageConfig
  export const routes: RouteObject[]
}

declare module 'virtual:onoxm-auto-router/vue' {
  import type { RouteRecordRaw } from 'vue-router'

  export type PageConfig = Partial<
    Omit<RouteRecordRaw, 'component' | 'children'> & {
      type?: 'single' | 'wrap'
    }
  >

  export const defineConfig: (config: PageConfig) => PageConfig
  export const routes: RouteRecordRaw[]
}
