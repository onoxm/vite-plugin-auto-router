/**
 * Vite 插件配置选项类型
 * @description 定义自动路由插件的可配置项
 */

/**
 * 通用配置选项（不含 framework，用于框架特定入口）
 */
export interface OnoVitePluginOptionsBase {
  pagesDir?: string
  /**
   * @deprecated This option will be removed in v1.0.0.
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
   * `virtualModule: false`, but this mode will be completely removed in v1.0.0.
   */
  routesFile?: string
  keepHome?: boolean
  keepRoot?: boolean
  lazy?: boolean
  /**
   * @deprecated This option will be removed in v1.0.0. HMR is now enabled by default
   * and no longer requires manual configuration. Simply remove this option.
   */
  hmr?: boolean
  /**
   * @deprecated This option will be removed in v1.0.0.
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
   * `virtualModule: false`, but this mode will be completely removed in v1.0.0.
   */
  hmrDebounceMs?: number
  configPattern?: string
  /**
   * @deprecated This option will be removed in v1.0.0.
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
   * `virtualModule: false`, but this mode will be completely removed in v1.0.0.
   */
  onGenerated?: (filePaths: string[]) => Promise<void> | void
  /**
   * 控制是否在控制台输出路由树形预览，与是否写盘无关。
   * - `false`（默认）：不输出
   * - `'tree'`：输出可读的路由树形结构、组件列表、配置导入及目标文件路径
   *
   * 注意：此参数仅负责打印预览，不影响文件写入；写盘由 `dryRun` / `virtualModule` 控制。
   */
  log?: false | 'tree'
  /**
   * @deprecated This option will be removed in v1.0.0.
   *
   * Reason: With the introduction of virtual modules in v0.9.0, route configurations
   * are no longer written to disk by default. The need to "preview without writing"
   * is now inherently satisfied by the architecture itself.
   *
   * Alternative: Set `virtualModule: true` and enable `log: 'tree'` to preview the route
   * structure in the console without affecting the file system.
   *
   * Migration example:
   * ```ts
   * // Before
   * autoRouter({
   *   dryRun: true
   * })
   *
   * // After
   * autoRouter({
   *   virtualModule: true,
   *   log: 'tree'  // Outputs the route tree structure to the console
   * })
   * ```
   *
   * Note: If you still need the file-writing mode, you may temporarily set
   * `virtualModule: false`, but this mode will be completely removed in v1.0.0.
   */
  dryRun?: boolean
  /** 启用虚拟模块模式：路由代码通过 virtual:onoxm-auto-router/{react|vue} 提供，不写盘 */
  virtualModule?: boolean
}

/**
 * Vite 插件配置选项（含 framework，用于通用入口）
 */
export interface OnoVitePluginOptions extends OnoVitePluginOptionsBase {
  framework?: 'react' | 'vue'
}
