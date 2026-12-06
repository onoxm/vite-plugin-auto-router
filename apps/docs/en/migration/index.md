# Version Migration

## 0.9.x → 0.10.0

v0.10.0 is a cleanup release. The following options have been removed; delete them from `vite.config.ts` directly:

| Removed option  | Migration path                                            |
| --------------- | --------------------------------------------------------- |
| `virtualModule` | No longer needed; the virtual module is now the only mode |
| `routesFile`    | No longer needed; routes are never written to disk        |
| `hmr`           | No longer needed; HMR is enabled by default               |
| `hmrDebounceMs` | No longer needed                                          |
| `dryRun`        | Use `log: 'tree'` / `log: 'json'` for preview instead     |
| `onGenerated`   | No longer needed                                          |

::: code-group

```ts [0.9.x]
autoRouter({
  virtualModule: true,
  hmr: true,
  dryRun: false
})
```

```ts [0.10.0+]
autoRouter() // if you don't need other options
// or
autoRouter({ log: 'tree' }) // if you want a preview
```

:::

## 0.10.x → 0.11.0

0.11.0 introduces `__layout__` (renamed to `+layout` in 0.13; the old name still works), `(group)`, and `asIndex`, and **changes no existing behavior** (`type: 'wrap'` is kept as-is), but there are three edge cases to know:

1. The reserved layout name (then `__layout__`, now `+layout`) changes from an ordinary page to a **reserved name** — a page file previously using that name no longer generates a route;
2. `(group)` directories **no longer produce a literal URL segment**;
3. **Leaf pages no longer get an extra index child route shell**:

   ```ts
   // 0.10.x
   { path: '/about', children: [{ path: '', index: true, element }] }
   // 0.11.0+
   { path: '/about', element }
   ```

   Nodes with real children are unchanged; pages that genuinely need an index layer write `asIndex: true` explicitly.

## 0.11.x → 0.12.0

0.12.0 adds two capabilities, and both take effect **only when you explicitly enable them**:

| Capability             | How to enable                                                                      | Description                                                                      |
| ---------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Typed navigation       | Install `@onoxm/auto-router-preset-react` / `-vue` and pass `preset` to the plugin | Generates `onoxm-auto-router.d.ts` so navigation gets path and param completions |
| Custom metadata output | Pass your own function to `preset`                                                 | See [preset Output](/en/reference/preset)                                        |

A new plugin option `typesDir` is also added, to explicitly specify the directory for `vite-env.d.ts` and generated files (auto-detected when not set).

## 0.12.x → 0.13.x

The reserved layout filename changes from `__layout__` to `+layout`:

```text
src/pages/__layout__.tsx  →  src/pages/+layout.tsx
```

- The old `__layout__` name still works, but the build emits a one-time deprecation warning;
- Having both `+layout` and `__layout__` in the same directory throws an error;
- The old name will be removed in **1.0**.

With [`migrateConfig`](/en/reference/options#migrateconfig) enabled, the migration performs this rename together with config inlining (`dry-run` only previews it).

## `type: 'wrap'` → `+layout`

`type: 'wrap'` hoists the page's extra props onto the parent and swallows the index layer, so the shell and the page cannot be separated. `+layout` makes them two independent files:

| Aspect        | `type: 'wrap'`                           | `+layout`                                                |
| ------------- | ---------------------------------------- | -------------------------------------------------------- |
| URL segment   | Inherits the page's directory (hoisted)  | Inherits the directory; group → pathless                 |
| Shell vs page | One file — the page doubles as the shell | Two files — `+layout` shell and page are separate        |
| Index layer   | Swallowed                                | **Preserved**                                            |
| Config files  | `index.config.ts` carries both           | `+layout.config.ts` (subtree) + `index.config.ts` (page) |

Migration steps:

1. Move the shell markup from `index.tsx` into `+layout.tsx`;
2. Move subtree-level fields (`loader` / `handle` / `path`, etc.) from `index.config.ts` into `+layout.config.ts`, and drop `type: 'wrap'`;
3. To keep an exact page at the directory path, add a new `index.tsx`;
4. If the directory only has child pages (no page of its own), no new `index.tsx` is needed.

::: warning Timeline
`type: 'wrap'` behaves unchanged in 0.11.x–0.12.x (no warning, no behavior change) and is planned for removal after 0.12.0. Use `+layout` for new code; see [Directory Layouts](/en/guide/layouts) for details.
:::

## `__root__` → root `+layout`

`__root__` and `keepRoot` are deprecated, superseded by a `+layout` in the pages root:

```text
src/pages/__root__.tsx  →  src/pages/+layout.tsx
```

With [`migrateConfig`](/en/reference/options#migrateconfig) enabled, this rename is done automatically (the `__root__.config.*` file is renamed and inlined too); it is skipped when `keepRoot: true`, because `__root__` is then intentionally kept as a plain route.

Behavior difference: a root `+layout` is the root container itself, and top-level `404` / `notfound` nests inside it, exactly as with `__root__`. But the two **cannot coexist** — having both throws; with `keepRoot: true`, `__root__` is kept as a plain route, so there is no conflict.

`__root__` and `keepRoot` are planned for removal after 0.12.0.

## `log` → `preset: log.tree` / `log.json`

The old `log` option is deprecated; the built-in log presets are recommended instead:

```ts
// old style: prints on every generation
autoRouter({ log: 'tree' })

// new style: prints only when the route structure changes
import { log } from '@onoxm/vite-plugin-auto-router/log'
autoRouter({ preset: log.tree })
```

The two produce byte-for-byte identical output. The old `log` keeps its behavior unchanged and is only marked deprecated; passing `log` together with a log preset, or passing two log presets, throws.
