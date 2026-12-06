# Page Config

A page config file sits in the **same directory with the same name** as the page component; its extension is determined by `configPattern` (default `/**/*.config.{js,ts,jsx,tsx}`):

```text
src/pages/user/index.tsx
src/pages/user/index.config.ts   # applies to the /user route
```

> You can also put the config directly in the page file (`export const routeConfig = {...}`); see [Inline page config](/en/guide/pages). The two are mutually exclusive.

## Available fields

Page configs inherit each framework's route type:

- **React**: inherits `RouteObject`, with `Component`, `element`, `children`, `index` removed;
- **Vue**: inherits `RouteRecordRaw`, with `component`, `children` removed.

On top of that they add:

| Option    | Type                 | Default     | Description                                                                                           |
| --------- | -------------------- | ----------- | ----------------------------------------------------------------------------------------------------- |
| `type`    | `'single' \| 'wrap'` | `'single'`  | Route type. **Deprecated** — use `__layout__`                                                         |
| `path`    | `string`             | `undefined` | Route path, supports the `[currentPath]` placeholder; **must not be an empty string**                 |
| `asIndex` | `boolean`            | `undefined` | Push this leaf page down into an index child route under its own path                                 |
| `name`    | `string`             | `undefined` | Unique route name; defaults to the resolved path, must be a non-empty string unique across all routes |
| `*`       | `any`                | `any`       | The remaining fields inherit from the framework's native route type                                   |

::: warning Default export and named `routeConfig`
Config files use `export default`; the named form `export const routeConfig = ...` (the shape produced by migration) is also supported. Other named exports are still unsupported: the plugin skips the file and prints a warning.
:::

## `type`

### `single`

Default. The page component is generated as a standalone route.

### `wrap` (deprecated)

The page component acts as a parent route container wrapping the child routes beneath it. **New code should use [`__layout__`](/en/guide/layouts)** — it preserves the index layer and lets the shell and the page live in two files.

`type: 'wrap'` behaves unchanged in 0.11.x–0.12.x (no warning, no behavior change) and is planned for removal after 0.12.0.

## `path`

`path` overrides the directory-derived path and supports `[currentPath]` to reference the current path:

```ts
// src/pages/user/index.config.ts
export default defineConfig({
  // replaces /user with /users/v2
  path: '/users/v2'
})

export default defineConfig({
  // replaces /user with /user/v2
  path: '[currentPath]/v2'
})
```

::: danger An empty `path` throws
An empty string expresses no intent — a route path is always derived from the directory (a group directory has no segment at all), so an empty string in a config would be dropped by downstream truthiness checks anyway. The plugin therefore **throws and names the file** (page configs and `__layout__.config.*` alike).

- To express "occupies no URL segment": use [route groups](/en/guide/route-groups);
- To make a page match its own path exactly: [`asIndex: true`](#asindex);
- To disable this config: just delete the config file (it is optional anyway).
  :::

## `asIndex`

By default a **leaf** page emits `{ path, element }` directly, without an extra index child route. To make a page "own its path while its content sits in the index layer", set `asIndex: true` in its config:

```ts
// src/pages/about.config.ts
export default defineConfig({
  asIndex: true
})
```

The generated output expresses the index child route following each framework's native rules:

::: code-group

```ts [React]
{ path: '/about', children: [{ index: true, element: About }] }
```

```ts [Vue]
{ path: '/about', children: [{ path: '', component: About }] }
```

:::

A few notes:

- **Only meaningful for leaf pages**: a page that really has child routes is split anyway, so `asIndex` changes nothing there; `false` is the same as leaving it unset.
- **Writing it in the wrong place throws**: setting it in a `__layout__.config.*` layout config, or together with `type: 'wrap'`, raises an error — layouts and wrap pages are shells themselves, so "push myself down into an index child route" does not exist.
- You **cannot** write `index` directly in a React page config: `index` is a react-router output field, not a config entry; use `asIndex` to express the same intent.

## `name`

The default route name equals the resolved final path (the result after stripping `(group)` segments and applying a `path` rename), so the name follows `path` renames.

To truly decouple them, write `name` explicitly:

```ts
export default defineConfig({
  path: '/users/v2',
  name: 'userIndex' // however path changes later, { name: 'userIndex' } points to this route
})
```

Constraints:

- Must be a non-empty string;
- Must be globally unique; a duplicate after resolution throws at generation time instead of surfacing at runtime;
- With an explicit `name`, the enhancement packages' `{ name, params }` form cannot derive param keys from the path, and `params` falls back to a wide type.

## React hydrate fields

`hydrateFallbackElement` and `HydrateFallback` switch the page to React Router's `lazy` mode; see [React Projects](/en/guide/react#hydratefallbackelement-hydratefallback) for details.
