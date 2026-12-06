# Pages and Directories

## Page component identification rules

A single directory may contain both pages and regular components; the identification rules differ per framework.

### React projects

- **Page components**: components in the pages folder that use a **default export** (`export default`)
- **Regular components**: components in the pages folder that use a **named export** (`export const`)

### Vue projects

- **Page components**:
  - **Direct child components** of the pages folder (e.g. `src/views/about.vue`)
  - In nested folders, only `index.vue` (e.g. `src/views/a/b/index.vue`)
- **Regular components**: files in nested folders that are not `index.vue` (e.g. `src/views/a/b.vue`)

## Ignored directories

When scanning `pagesDir`, the following directory names are skipped (as is every directory starting with `.`); files inside them **never become routes**:

| Category             | Directory names                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Dependencies / VCS   | `node_modules`, `.git`, `.hg`, `.svn`, `.github`, `.vscode`, `.idea`                                            |
| Build output / tests | `dist`, `build`, `out`, `.next`, `.nuxt`, `.cache`, `.turbo`, `.vite`, `test`, `tests`, `__tests__`, `__test__` |

The second group of names has nothing to do with pages, so skipping one emits a warning (listing the skipped directories, each directory reported once); obvious skips such as `node_modules` stay silent.

::: warning Directory name rules cannot be disabled
If you really need pages under a directory named `test` / `build`, rename it (e.g. `views/acceptance/`).
:::

## Special pages

| File               | Result                                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `home`             | Path automatically converted to `/`, used as the home route (`keepHome` disables this conversion)                |
| `404` / `notfound` | Path automatically converted to the 404 route (React: `/*`, Vue: `/:pathMatch(.*)*`)                             |
| `__root__`         | Acts as the root route container wrapping all other routes. **Deprecated**; superseded by a root-level `+layout` |
| `+layout` (root)   | Becomes the root container and replaces `__root__`; the two **cannot coexist** — having both throws              |

About the 404 page:

- When `__root__` is the active root container (the default), the 404 route becomes the **last child** of the root route, so it reuses the root layout.
- Otherwise (no `__root__` page, or `keepRoot: true`), it is a standalone top-level route, not nested under any parent.
- A 404 / notfound page is **not allowed** inside a route group directory; see [Route Groups](/en/guide/route-groups).

## Inline page config (`routeConfig`)

::: warning Standalone `*.config.*` files are planned for removal in 1.0
They still work and behave exactly as before, but the build prints one notice per file. Prefer switching to an inline `routeConfig` export, or enable [`migrateConfig`](/en/reference/options#migrateconfig) to migrate automatically.
:::

Instead of a separate `*.config.*` file, a page component can export a `routeConfig` object directly. The feature is **off by default**; enable it through the plugin option:

```ts
// vite.config.ts
autoRouter({ routeConfig: true }) // use the default export name "routeConfig"
autoRouter({ routeConfig: 'pageConfig' }) // or a custom export name
```

```tsx
// src/pages/about.tsx
import type { RouteConfig } from 'virtual:onoxm-auto-router/react'

export const routeConfig: RouteConfig = {
  path: '/about-us',
  asIndex: true
}

export default function About() {
  return <div>About</div>
}
```

In Vue, put it in a **plain `<script lang="ts">` block** (it can coexist with `<script setup>`):

```vue
<script lang="ts">
  import type { RouteConfig } from 'virtual:onoxm-auto-router/vue'

  export const routeConfig: RouteConfig = {
    path: '/vue-about'
  }
</script>

<script setup lang="ts">
  const title = 'Vue About'
</script>

<template>
  <h1>{{ title }}</h1>
</template>
```

Use `import type` for the type: it is erased at compile time and adds no runtime import. The plain `<script>` **must include `lang="ts"`**; otherwise Vue parses it as JavaScript and `import type` / type annotations become syntax errors. When a `<script setup>` block is also present, the plugin removes the plain `<script>` block if it only has type imports left after stripping `routeConfig`, so the page still gets its default export from setup; you do not need to add filler content to setup.

### Rules

- **Same shape as the config export of `*.config.*`**: an object literal, `defineConfig({...})`, or an arrow/function returning an object (config files accept a default export or a named `routeConfig`).
- **Static structure only**: literals, imported bindings, and globals. Function values (such as `loader`) are copied verbatim into the generated route file.
- **Referencing a top-level definition in the same file is forbidden**: `const base = {...}; export const routeConfig = base` throws. Inline the value instead; for anything larger, use a standalone config module (below) or a `*.config.*` file.
- Object keys, function parameters / local variables, and type positions that happen to share a top-level name are not treated as references, so they do not raise false errors.
- **Mutually exclusive with a sibling `*.config.*`**: having both throws.
- Only `export const routeConfig = ...` in the page file (or `const routeConfig = ...` + `export { routeConfig }`) is recognized. Re-exporting an `import` binding is covered by "Standalone config module" below; a pure re-export (`export { routeConfig } from './x'`) counts as "no inline config".
- **`<script setup>` cannot contain `export`**: use a plain `<script>` block; Vue's compiler / Volar reject exports inside `<script setup>`.
- `routeConfig` is **stripped from the page module** before framework compilation: the module only keeps the default-exported component, so React Fast Refresh works normally. Do **not** reference `routeConfig` inside the component — after stripping it becomes a `ReferenceError`.

### Standalone config module

A complex config (`loader` / permissions / a large `meta`) can live in its own module and be imported by the page:

```ts
// pages/order/detail.route.ts
export default {
  path: '/custom',
  meta: { title: 'Order detail' },
  loader: () => fetchDetail()
}
```

```ts
// pages/order/detail.tsx
import routeConfig from './detail.route'

export { routeConfig }
// or: import cfg from './detail.route' + export const routeConfig = cfg
```

- The generated route file copies this import and references the binding directly; the module source is never inlined. Deleting the module is a compile-time error.
- The module must **default-export an object literal, or a call returning one** (such as `defineConfig({...})`); arrow/function exports throw at build time.
- At build time the plugin only reads `path` / `name` / `asIndex` / `type`, which must be **static literals**; all other fields (`meta` / `loader` / `redirect`, etc.) are spread at runtime through the import.
- Only default imports are supported (`import cfg from './x'` or `import { default as cfg } from './x'`); paths may be relative or use the `@/` alias.
- The page export is stripped by the transform too; the import statement is kept (the component may still use it).

### Migrating from `*.config.*`

With `migrateConfig` enabled, the plugin moves each paired `*.config.*` into the page before generation and deletes the old file:

```ts
autoRouter({ routeConfig: true, migrateConfig: true })
```

The migration copies the config file's imports (deduplicated) and writes the config as the page's `export const routeConfig = ...`. For a Vue page without a plain `<script>` block, the plugin adds one and keeps any existing `<script setup>`.

Preview the changes first with dry-run:

```ts
autoRouter({ routeConfig: true, migrateConfig: 'dry-run' })
```

Dry-run prints a `[dry-run]` plan and does not write pages or delete config files. You can also trigger it with `vite build -- --dry-run` / `vite dev -- --dry-run`.

If the files to migrate are not named `*.config.*`, set the glob separately with the object form:

```ts
autoRouter({
  routeConfig: true,
  migrateConfig: { configPattern: '/**/*.meta.{js,ts}' }
})
```

`configPattern` falls back to the plugin's `configPattern` when omitted, and `dryRun: true` is equivalent to `'dry-run'`. This keeps migration usable even after `*.config.*` scanning is removed in 1.0.

Config files may use `export default {...}` / `export default defineConfig({...})`, or the named form `export const routeConfig = ...`. A `defineConfig(...)` wrapper is **always removed** by the migration; when it comes from `virtual:onoxm-auto-router/{react|vue}`, the page also gets a type annotation:

```ts
// before: a/config.ts
import { defineConfig } from 'virtual:onoxm-auto-router/vue'
export default defineConfig({ name: 'a' })

// after: a/+layout.vue
import type { RouteConfig } from 'virtual:onoxm-auto-router/vue'
export const routeConfig: RouteConfig = { name: 'a' }
```

After migrating, the plugin prints a progress summary listing each rewritten config file and page.

Only configs that can be **inlined losslessly** are migrated; otherwise the file is skipped with a warning and left untouched:

- the config must be an object literal, `defineConfig({...})`, or a function returning an object;
- the file may contain nothing but imports and the config export;
- the config must not reference top-level definitions declared in that file (strict L2, see above);
- copied import names must not clash with bindings already in the page (including `<script setup>`).

### Field validation

Fields the plugin consumes are validated:

| Field                           | Expected             |
| ------------------------------- | -------------------- |
| `path` / `name` / `replacePath` | `string`             |
| `type`                          | `'single' \| 'wrap'` |
| `asIndex`                       | `boolean`            |

- Invalid values in an inline config throw; in `*.config.*` they only warn first, so existing projects keep building.
- Values that cannot be determined statically (e.g. an imported constant) skip validation.
- Shape mismatch: the default name `routeConfig` warns (deduplicated per file); a custom name throws.

## Example directory structure

::: code-group

```text [React]
src/
├── pages/
│   ├── index.tsx
│   ├── __root__.tsx        # deprecated, prefer +layout.tsx
│   ├── 404.tsx
│   └── user/
│       ├── index.tsx
│       ├── index.config.ts
│       ├── [id].tsx
│       └── [id].config.ts
```

```text [Vue]
src/
├── views/
│   ├── 404.vue
│   ├── home/
│   │   ├── index.vue
│   │   └── index.meta.ts
│   └── user/
│       ├── index.vue
│       ├── index.meta.ts
│       ├── [id].vue
│       └── [id].meta.ts
```

:::

In the example above, `user/[id].tsx` maps to the path `/user/:id` (React) and `/user/:id` (Vue). The path pattern is written as `[id]` in page configs, generated files, and enhancement packages, and the plugin converts it to each framework's native syntax.

## Related

- [Route Groups](/en/guide/route-groups)
- [Directory Layouts](/en/guide/layouts)
- [Page Config](/en/reference/page-config)
