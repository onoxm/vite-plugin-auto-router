/**
 * Vite 插件配置选项类型
 * @description 定义自动路由插件的可配置项
 */

import type { BuiltinLogPreset } from '../log'
import type { MigrateConfigSetting } from '../core/migrate-config'
import type { LogMode } from '../utils'
import type { Preset } from './preset'

/** `preset` 配置项接受的条目：用户 preset 函数或内置日志标记 */
export type PresetInput = Preset | BuiltinLogPreset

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
   * @deprecated The `__root__` page is superseded by a root-level `+layout`
   * file (`pages/+layout.tsx` / `pages/+layout.vue`), which becomes the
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
   * Read route config from an inline export inside the page component file
   * instead of (or in addition to) a separate `*.config.*` file.
   *
   * - `false` / `undefined`: disabled — page files are never parsed for config
   * - `true`: enabled, using the default export name `routeConfig`
   * - `string`: enabled, using that export name (pages and `+layout` share it)
   *
   * The export shape must match a `*.config.*` default export: an object literal,
   * `defineConfig({...})`, or an arrow/function returning an object. If a page
   * has both an inline config and a `*.config.*` file, generation throws.
   *
   * @default false
   */
  routeConfig?: boolean | string
  /**
   * Automatically migrate each `*.config.*` file (paired with a page component)
   * to an inline `routeConfig` export in that page, then delete the old file.
   *
   * The migration is lossless or it does not happen: files are skipped with a
   * warning when the default export shape is unsupported, when the file declares
   * top-level definitions referenced by the config, when it contains statements
   * beyond imports and the default export, or when a copied import name clashes
   * with the page. Skipped files are left untouched.
   *
   * Requires `routeConfig` to inline `*.config.*`. When `routeConfig` is disabled,
   * the migration only renames legacy layout files (`__layout__.*` and the pages-root
   * `__root__.*` to `+layout.*`); standalone config files are left untouched.
   * Runs on both dev and build, and writes the changes to disk. Legacy layout files
   * are renamed as part of the migration (`__root__` is skipped when `keepRoot: true`).
   *
   * Set to `true` / `'dry-run'` to use the main `configPattern`; pass an object
   * (`{ configPattern, dryRun }`) to scan a different pattern and/or preview
   * without writing. This object form keeps the migration working even after
   * `*.config.*` scanning itself is removed.
   *
   * @default false
   */
  migrateConfig?: MigrateConfigSetting
  /**
   * Print a preview of the generated routes to the console.
   * - `false`: no output
   * - `'tree'`: readable route tree, component list, config imports and target file path
   * - `'json'`: formatted (2-space indented) JSON containing resolved component
   *   names, route tree, config imports, framework and routes file path, readable
   *   in the console and parseable by tools
   * @default false
   * @deprecated Use the built-in log presets instead:
   * `import { log } from '@onoxm/vite-plugin-auto-router/log'` and pass
   * `preset: log.tree` / `preset: log.json`. They print the same preview but
   * only when the route structure changes; this option still prints on every
   * regeneration. Kept as an alias until 1.0.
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
  /**
   * Directory for generated type declarations, relative to the project root.
   * The virtual module reference is appended to `<typesDir>/vite-env.d.ts`
   * (created when missing), and presets write their `.d.ts` files here.
   *
   * Takes precedence over auto-detection. When omitted, the plugin searches
   * upward from `pagesDir` for an existing `vite-env.d.ts`, then falls back to
   * `src/` and the project root; if none exists, it creates `src/vite-env.d.ts`
   * when `src/` is present, otherwise `vite-env.d.ts` at the root. Must stay
   * inside the project root.
   * @default undefined
   */
  typesDir?: string
  /**
   * Route preset(s) to run after the route metadata is generated.
   * Each preset receives the final route metadata and describes the files to
   * write; the plugin owns writing and reference injection.
   *
   * Presets are skipped when the generated route metadata is unchanged, so they
   * must be pure functions of their input. Passing an array runs them in order;
   * duplicate output paths throw.
   *
   * `log.tree` / `log.json` (from `@onoxm/vite-plugin-auto-router/log`) are
   * built-in entries: they share the same fingerprint gate as presets, so the
   * preview is printed only when the route structure changes (not on every page
   * content edit). The deprecated `log` option still prints on every
   * regeneration. They cannot be combined with each other or with `log`.
   *
   * Used by `@onoxm/auto-router-preset-react` / `@onoxm/auto-router-preset-vue`,
   * and by users who want to derive their own route manifest.
   * @default undefined
   */
  preset?: PresetInput | PresetInput[]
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
