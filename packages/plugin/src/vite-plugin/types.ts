/**
 * Vite 插件配置选项类型
 * @description 定义自动路由插件的可配置项
 */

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
   * Path of the file where the generated route code is written
   * (write-to-disk mode only), relative to the project root.
   * @default 'src/router/autoRouter.{tsx,jsx,ts,js}' (depends on framework and project language)
   * @deprecated This option will be removed in v0.10.0.
   *
   * Reason: v0.9.0 introduces the virtual module mechanism. Route configurations
   * are no longer written to disk; instead, they are provided in-memory via
   * `virtual:onoxm-auto-router`. Therefore, specifying a generated file path is no
   * longer necessary.
   *
   * Alternative: Remove this option and update page config files to import from:
   * ```ts
   * import { defineConfig } from 'virtual:onoxm-auto-router'
   * ```
   *
   * Migration steps:
   * 1. Remove the `routesFile` field from your plugin configuration.
   * 2. Replace all `import { defineConfig } from '../../router/autoRouter'`
   *    in page config files with `import { defineConfig } from 'virtual:onoxm-auto-router'`.
   * 3. Remove the generated route file entry from your `.gitignore`.
   *
   * Note: If you still need the file-writing mode, you may temporarily set
   * `virtualModule: false`, but this mode will be completely removed in v0.10.0.
   */
  routesFile?: string
  /**
   * Keep the `home` page as a literal `/home` route instead of mapping it to `/`.
   * @default false
   */
  keepHome?: boolean
  /**
   * Keep the `__root__` page as a literal route instead of using it as the
   * root layout that wraps all other routes.
   * @default false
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
   * @deprecated This option will be removed in v0.10.0. HMR is now enabled by default
   * and no longer requires manual configuration. Simply remove this option.
   */
  hmr?: boolean
  /**
   * @deprecated This option will be removed in v0.10.0.
   *
   * Reason: With the introduction of virtual modules in v0.9.0, HMR no longer relies
   * on file system watchers or disk I/O. Instead, it invalidates the virtual module
   * directly via Vite's `moduleGraph.invalidateModule()`. Therefore, debounce control
   * for file writes is no longer needed.
   *
   * Alternative: Remove this option. HMR in virtual module mode is managed by Vite's
   * internal mechanisms, responding faster without requiring additional configuration.
   *
   * Migration example:
   * ```ts
   * // Before
   * autoRouter({
   *   hmrDebounceMs: 200
   * })
   *
   * // After (no longer needed in virtual module mode)
   * autoRouter({
   *   virtualMode: true
   * })
   * ```
   *
   * Note: If you still need the file-writing mode, you may temporarily set
   * `virtualModule: false`, but this mode will be completely removed in v0.10.0.
   */
  hmrDebounceMs?: number
  /**
   * Glob pattern for page route config files, resolved relative to `pagesDir`.
   * Defaults to matching all `*.config.{js,ts,jsx,tsx}` files under `pagesDir`.
   */
  configPattern?: string
  /**
   * @deprecated This option will be removed in v0.10.0.
   *
   * Reason: With the introduction of virtual modules in v0.9.0, route configurations
   * are no longer generated as physical files, so the semantics of a "file generated"
   * callback are no longer valid.
   *
   * Alternative: If you need to execute custom logic after the route tree updates,
   * use Vite plugin hooks or listen to HMR events for the virtual module.
   *
   * Migration example:
   * ```ts
   * // Before
   * autoRouter({
   *   onGenerated: async (filePaths) => {
   *     console.log('Generated:', filePaths)
   *   }
   * })
   *
   * // After (in virtual module mode, this callback is no longer invoked;
   * // route updates are handled automatically by Vite HMR)
   * autoRouter({
   *   virtualMode: true
   * })
   * ```
   *
   * Note: If you still need the file-writing mode, you may temporarily set
   * `virtualModule: false`, but this mode will be completely removed in v0.10.0.
   */
  onGenerated?: (filePaths: string[]) => Promise<void> | void
  /**
   * Print a preview of the generated routes to the console, independent of
   * whether routes are written to disk.
   * - `false`: no output
   * - `'tree'`: readable route tree, component list, config imports and target file path
   * - `'json'`: formatted (2-space indented) JSON containing resolved component
   *   names, route tree, config imports, framework and routes file path, readable
   *   in the console and parseable by tools
   *
   * Note: this option only controls console output; disk writing is controlled
   * by `virtualModule`.
   * @default false
   */
  log?: false | 'tree' | 'json'
  /**
   * @deprecated This option will be removed in v0.10.0.
   * Enable dry-run mode: the plugin will not write any files to disk.
   * @default false
   */
  dryRun?: boolean
  /**
   * @deprecated This option will be removed in v0.10.0.
   * Enable virtual module mode: the route code is provided in-memory via
   * `virtual:onoxm-auto-router/{react|vue}` instead of being written to disk.
   * In TS projects the plugin automatically injects a `vite-env.d.ts` reference
   * to `@onoxm/vite-plugin-auto-router/virtual`.
   * @default false
   */
  virtualModule?: boolean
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
