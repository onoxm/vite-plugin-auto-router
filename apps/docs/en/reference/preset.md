# preset Output

`preset` turns the generated route metadata into files you own — route manifests, navigation data, type declarations, and more. Route code itself is still served from the virtual module; **only what `preset` returns is written to disk**.

::: tip JS projects
Projects without a `tsconfig.json` cannot consume type declarations, so `preset` outputs ending in `.d.ts` / `.d.mts` / `.d.cts` are skipped and `references` are not injected; regular outputs such as JSON or TS source files are generated as usual.
:::

## Basic usage

```ts
import type { PresetContext } from '@onoxm/vite-plugin-auto-router/preset'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'
import { defineConfig } from 'vite'

const routeManifest = ({ routes }: PresetContext) => ({
  files: [
    {
      path: 'src/config/routes.json',
      content: JSON.stringify(routes, null, 2)
    }
  ]
})

export default defineConfig({
  plugins: [onoAutoRouter({ preset: routeManifest })]
})
```

## `PresetContext`

| Field         | Type               | Description                                                                                                                                                                                                                                                                      |
| ------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `framework`   | `'react' \| 'vue'` | Current framework                                                                                                                                                                                                                                                                |
| `projectRoot` | `string`           | Vite root (absolute path)                                                                                                                                                                                                                                                        |
| `pagesDir`    | `string`           | Pages directory (relative to `projectRoot`)                                                                                                                                                                                                                                      |
| `typesDir`    | `string`           | Directory for type files (project-root relative): the plugin option `typesDir` when set (an explicit setting wins), otherwise the auto-detected directory containing `vite-env.d.ts`, or an empty string at the project root. `.d.ts` files written here need no extra reference |
| `routesFile`  | `string`           | Virtual module id (`virtual:onoxm-auto-router/{react\|vue}`)                                                                                                                                                                                                                     |
| `routes`      | `RouteRecord[]`    | Flat list in route-tree pre-order                                                                                                                                                                                                                                                |
| `meta`        | `RouteMeta`        | `paths` / `patterns` / `names` derived from `routes`                                                                                                                                                                                                                             |

Each `RouteRecord` describes one route: `path` (dynamic segments in `[id]` form), `name` (defaults to `path`), `params`, and the optional `index` / `layout` / `notFound`, `componentPath`, `groups`, `layouts`, `parentPath`, plus the page `config` after plugin-reserved fields are removed.

## Return value

| Field        | Description                                                                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `files`      | `{ path, content }[]`, with paths relative to `projectRoot`                                                                                                                      |
| `references` | `/// <reference path="..." />` paths appended to `vite-env.d.ts`; not injected when `injectTypes: false`. Files written into `typesDir` (next to `vite-env.d.ts`) do not need it |

## Behavior

- **Runs only when route metadata changes**: editing page component contents does not trigger it; adding / removing pages, changing directories, groups, layouts, `path` / `name`, or page config does.
- **Idempotent writes**: files are not rewritten when the content is identical, so TypeScript / Vite are not re-triggered on every save.
- **Paths must stay inside `projectRoot`**: multiple presets writing the same path throw instead of silently overwriting.
- **Arrays run in order**, so several output producers can be combined; **an empty array is equivalent to omitting it** and costs nothing.
- **Error semantics**: in dev the error is logged and serving continues; under `vite build` the build fails. A failed round is not marked as processed, so the next round retries automatically.
- If your source code imports the generated files, add them to version control.

## Built-in log presets

`log.tree` / `log.json` are special `preset` entries equivalent to the old `log` option's preview output, but printed only when the route structure changes:

```ts
import { log } from '@onoxm/vite-plugin-auto-router/log'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  // or preset: log.json
  plugins: [onoAutoRouter({ preset: log.tree })]
})
```

- The output is identical to `log: 'tree'` / `log: 'json'` (tree keeps the plugin name prefix; json stays pure JSON);
- They share the same metadata fingerprint gate as regular presets: **printed only when the route structure changes**;
- They cannot be configured together with another log preset or with the `log` option; conflicts throw;
- Configuring only a log preset writes no files.

## Enhancement package presets

The `preset`s exported by the two enhancement packages are ordinary presets; pass them straight to the option:

```ts
import { preset } from '@onoxm/auto-router-preset-react'
import { log } from '@onoxm/vite-plugin-auto-router/log'

export default defineConfig({
  plugins: [onoAutoRouter({ preset: [preset, log.tree] })]
})
```

Do not call it as a factory function — `preset` **is** that function. See [Typed Navigation](/en/guide/typed-navigation) for details.
