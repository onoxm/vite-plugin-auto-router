/**
 * Vite 插件配置选项类型
 * @description 定义自动路由插件的可配置项
 */

import type { LogMode } from '../utils'

/**
 * 通用配置选项（不含 framework，用于框架特定入口）
 */
export interface OnoVitePluginOptionsBase {
  /**
   * Directory to scan for page components, relative to the project root.
   * The directory structure maps directly to the route hierarchy.
   * @default './src/pages'
   */
  pagesDir?: string
  /**
   * Keep the `home` page as a literal `/home` route instead of mapping it to `/`.
   * @default false
   */
  keepHome?: boolean
  /**
   * Keep the `__root__` page as a literal route instead of using it as the
   * root layout that wraps all other routes.
   * @default false
   * @deprecated The `__root__` page is superseded by a root-level `__layout__`
   * file (`pages/__layout__.tsx` / `pages/__layout__.vue`), which becomes the
   * root container. `__root__` and `keepRoot` are planned for removal after 0.12.0.
   */
  keepRoot?: boolean
  /**
   * Load page components lazily. React: `React.lazy` wrapped in `Suspense`
   * (or React Router `lazy` when a hydrate fallback is configured).
   * Vue: async route components.
   * @default true
   */
  lazy?: boolean
  /**
   * Glob pattern for page route config files, resolved relative to `pagesDir`.
   * Defaults to matching all `*.config.{js,ts,jsx,tsx}` files under `pagesDir`.
   */
  configPattern?: string
  /**
   * Print a preview of the generated routes to the console.
   * - `false`: no output
   * - `'tree'`: readable route tree, component list, config imports and target file path
   * - `'json'`: formatted (2-space indented) JSON containing resolved component
   *   names, route tree, config imports, framework and routes file path, readable
   *   in the console and parseable by tools
   * @default false
   */
  log?: LogMode
  /**
   * Inject the virtual module type reference
   * (`/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />`) into the
   * project's `vite-env.d.ts` automatically. Set to `false` to keep the plugin
   * from touching files in your source tree.
   * @default true
   */
  injectTypes?: boolean
}

/**
 * Vite 插件配置选项（含 framework，用于通用入口）
 */
export interface OnoVitePluginOptions extends OnoVitePluginOptionsBase {
  /**
   * Target framework. Only needed by the framework-agnostic `index` entry;
   * the `react` and `vue` entries set it automatically.
   * @default 'react'
   */
  framework?: 'react' | 'vue'
}
