# Plugin Options

| Option          | Type                             | Default                        | Description                                                                                                                                                                                                                                                                                                                                              |
| --------------- | -------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `framework`     | `'react' \| 'vue'`               | `'react'`                      | Framework type (usually determined by the import path; no manual configuration needed)                                                                                                                                                                                                                                                                   |
| `pagesDir`      | `string`                         | `'./src/pages'`                | Pages directory                                                                                                                                                                                                                                                                                                                                          |
| `keepHome`      | `boolean`                        | `false`                        | Whether to keep the `home` page (disables the automatic conversion to `/`)                                                                                                                                                                                                                                                                               |
| `keepRoot`      | `boolean`                        | `false`                        | Whether to keep the `__root__` page. **Deprecated** — only exists to control the deprecated `__root__` behavior and will be removed with it                                                                                                                                                                                                              |
| `lazy`          | `boolean`                        | `true`                         | Whether to enable lazy loading (React only)                                                                                                                                                                                                                                                                                                              |
| `routeConfig`   | `boolean \| string`              | `false`                        | Enable inline page config: `true` uses the default export name `routeConfig`, a string uses that name, `false` / omitted disables it. See [Inline page config](/en/guide/pages)                                                                                                                                                                          |
| `migrateConfig` | `boolean \| 'dry-run' \| object` | `false`                        | Automatically move each paired `*.config.*` into the page's `routeConfig` export and delete the old file; also renames legacy `__layout__` files and the pages-root `__root__` to `+layout`. Files that cannot be inlined losslessly are skipped with a warning. Without `routeConfig` only the layout rename runs and standalone configs stay untouched |
| `configPattern` | `string`                         | `/**/*.config.{js,ts,jsx,tsx}` | Page config file pattern; also the default scan pattern for `migrateConfig` when its own `configPattern` is omitted                                                                                                                                                                                                                                      |
| `log`           | `false \| 'tree' \| 'json'`      | `false`                        | Print a route preview to the console. **Deprecated** — use `preset: log.tree` / `log.json` instead (printed only when the route structure changes)                                                                                                                                                                                                       |
| `injectTypes`   | `boolean`                        | `true`                         | Whether to inject the virtual module type reference into `vite-env.d.ts` automatically; set to `false` to leave your source files completely untouched                                                                                                                                                                                                   |
| `typesDir`      | `string`                         | `undefined` (auto-detect)      | Directory for type files (project-root relative): both `vite-env.d.ts` and `onoxm-auto-router.d.ts` are written here. An explicit setting wins; when omitted, the plugin searches upward from `pagesDir` for the nearest `vite-env.d.ts`, falls back to `src/`, and lands on the project root when there is no `src/`. Must stay inside the project root |
| `preset`        | `Preset \| Preset[]`             | `undefined`                    | Emit files from the generated route metadata; see [preset Output](/en/reference/preset)                                                                                                                                                                                                                                                                  |

## Framework entry points

The three entries export the same plugin; only the default framework differs:

```ts
import autoRouter from '@onoxm/vite-plugin-auto-router/react' // same as framework: 'react'
import autoRouter from '@onoxm/vite-plugin-auto-router/vue' // same as framework: 'vue'
import autoRouter from '@onoxm/vite-plugin-auto-router' // requires an explicit framework
```

## `log` (deprecated)

`log` only controls whether a route preview is printed to the console:

- `false` (default): no output;
- `'tree'`: prints a readable route tree, the component list, config imports, and the target file path;
- `'json'`: prints formatted (2-space indented) JSON that can be read directly in the console, parsed by tooling, or piped.

```ts
autoRouter({ log: 'tree' })
autoRouter({ log: 'json' })
```

::: warning Use a preset instead
Prefer the built-in log presets `preset: log.tree` / `log.json`: the output is identical, but they print only when the route structure changes, so pure component content edits do not spam the console.

```ts
import { log } from '@onoxm/vite-plugin-auto-router/log'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [onoAutoRouter({ preset: log.tree })]
})
```

The old `log` option keeps its "print on every generation" behavior unchanged and is only marked deprecated. Passing `log` together with a log preset, or passing two log presets, throws.
:::

## `preset`

`preset` turns the generated route metadata into files you own — route manifests, navigation data, type declarations, and more. Arrays run in order; **an empty array is equivalent to omitting it**, creating no runners.

```ts
import type { PresetContext } from '@onoxm/vite-plugin-auto-router/preset'

const routeManifest = ({ routes }: PresetContext) => ({
  files: [
    {
      path: 'src/config/routes.json',
      content: JSON.stringify(routes, null, 2)
    }
  ]
})

export default defineConfig({
  plugins: [autoRouter({ preset: routeManifest })]
})
```

For the full contract, see [preset Output](/en/reference/preset).

## `routeConfig`

When enabled, a page file can export its route config directly, without a sibling `*.config.*`:

```ts
autoRouter({ routeConfig: true })
```

- `true`: look for the default export name `routeConfig`;
- a string: look for that name (must be a valid JS identifier, not `default` or a reserved word);
- `false` / omitted: disabled; page files are not scanned for config, and the output is byte-for-byte identical to the feature being absent.

The config may also live in a standalone module and be imported/re-exported by the page; see [Standalone config module](/en/guide/pages#standalone-config-module).

See [Inline page config](/en/guide/pages) for the syntax, reference rules, and field validation.

## `migrateConfig`

Type: `boolean | 'dry-run' | { configPattern?: string; dryRun?: boolean }`

When enabled, the plugin migrates each `*.config.*` into the paired page's inline `routeConfig` before generation, then deletes the old config file:

```ts
autoRouter({ routeConfig: true, migrateConfig: true })
```

Set it to `'dry-run'` to preview the changes without touching disk:

```ts
autoRouter({ routeConfig: true, migrateConfig: 'dry-run' })
```

The dry-run mode prints a `[dry-run]` plan and **does not write pages or delete config files**; routes are still generated from the original configs. Run once with `migrateConfig: true` to apply it.

The object form lets you set the migration glob separately and toggle dry-run explicitly:

```ts
autoRouter({
  routeConfig: true,
  migrateConfig: {
    configPattern: '/**/*.config.{js,ts,jsx,tsx}',
    dryRun: false
  }
})
```

- `configPattern` falls back to the plugin's `configPattern` when omitted;
- `dryRun: true` is equivalent to `'dry-run'`;
- `true` / `'dry-run'` are shorthands for the object form. The dedicated `configPattern` keeps migration usable after `*.config.*` scanning is removed in 1.0.

The migration also renames legacy layout filenames `__layout__.*` and the pages-root `__root__.*` to `+layout.*` (both the layout component and its paired config; `__root__` is skipped when `keepRoot: true`), so upgrading to 0.13 can complete both migrations at once. Under dry-run the rename is previewed only and never written; if a `+layout.*` target already exists, the build fails to avoid two layouts in one directory.

Using `migrateConfig` on its own (without `routeConfig`) does not throw; it only renames layouts and leaves `*.config.*` untouched, with a warning pointing at `routeConfig`:

```ts
// Only renames __layout__.* / pages-root __root__.* to +layout.*
autoRouter({ migrateConfig: true })
```

You can also enable it through the CLI flag. Vite rejects unknown options, so put the flag after `--`:

```bash
vite build -- --dry-run
vite dev -- --dry-run
```

- Only files that can be **inlined losslessly** are migrated: the default export must be an object literal / `defineConfig({...})` / a function returning an object, the file may contain nothing but imports and the default export, and the config must not reference top-level definitions declared in that file;
- The migration copies the config file's imports into the page (deduplicated) and writes the object as `export const routeConfig = ...`; a `defineConfig(...)` wrapper is always unwrapped and removed, and when it comes from the virtual module the page gets `import type { RouteConfig }` + `export const routeConfig: RouteConfig = ...`;
- Config files may use a default export or the named form `export const routeConfig = ...`;
- Files that cannot be inlined losslessly are **skipped with a warning**; the config file is left untouched and generation keeps using it;
- A progress summary is printed after migration (each rewritten config file → page);
- Inlining `*.config.*` requires `routeConfig`; without it the migration only renames layout files and leaves standalone configs untouched;
- Runs on both dev and build, writing the changes to disk.

The migrated output is equivalent to a hand-written inline config, so the generated route code is unchanged.

## `typesDir`

The types directory determines two things: where `vite-env.d.ts` is injected and where enhancement packages generate `onoxm-auto-router.d.ts`.

Resolution order:

1. **An explicit `typesDir` wins**: when set, only that directory is used and detection is skipped; a path outside the project root throws immediately.
2. When omitted, the plugin searches upward from `pagesDir` for the nearest `vite-env.d.ts` (e.g. `src/renderer/pages` hits `src/renderer/vite-env.d.ts` first).
3. If nothing is found upward, it falls back to `src/vite-env.d.ts`, then the root `vite-env.d.ts`.
4. If neither exists: create `src/vite-env.d.ts` when a `src/` directory exists, otherwise create `vite-env.d.ts` at the project root.

For the injection rules and the full comparison with `typesDir`, see [Virtual Modules and Type Injection](/en/reference/virtual-modules#type-injection-rules).
