# @onoxm/vite-plugin-auto-router

A Vite plugin for automatically generating React or Vue route files.

English | [中文](https://onoxm.github.io/ono-document/plugins/autoRouter.html)

## ✨ Features

- Auto-generate route configuration, no manual maintenance needed
- Supports both React and Vue frameworks
- Convention-based routing, automatically mapped by directory structure
- Supports dynamic route `[id]` syntax
- Route groups: wrap a directory name in parentheses to organize pages without adding a URL segment
- Directory layouts: a `__layout__` file turns a directory into a shell wrapping its subtree while **preserving the index layer** (recommended over `type: 'wrap'`)
- `home` page path automatically converted to `/` (configurable)
- `__root__` page as root route container, wrapping all other routes (configurable) — **deprecated**, prefer root-level `__layout__`
- Zero-config hot module replacement
- Supports page-level configuration files
- **Virtual module only**: route code is **always** served in-memory via `virtual:onoxm-auto-router/{react|vue}` and **never** written to disk (only `preset` outputs are, e.g. `src/onoxm-auto-router.d.ts` from an enhancement package)
- Injects the virtual module type reference into `vite-env.d.ts`, out-of-the-box TypeScript support
- Full IntelliSense: every plugin option ships with English JSDoc (including defaults) in the published type declarations — just hover in your IDE
- TypeScript type safety

## 🚀 Installation

```bash
npm install -D @onoxm/vite-plugin-auto-router
```

## 🔄 Migrating from v0.9.x

v0.10.0 is a cleanup release. The following options have been removed — please delete them from your `vite.config.ts`:

| Removed option  | What to do                                                    |
| --------------- | ------------------------------------------------------------- |
| `virtualModule` | No longer needed. Virtual module is now the only output mode. |
| `routesFile`    | No longer needed. Routes are never written to disk.           |
| `hmr`           | No longer needed. HMR is enabled by default.                  |
| `hmrDebounceMs` | No longer needed.                                             |
| `dryRun`        | Use `log: 'tree'` or `log: 'json'` for preview instead.       |
| `onGenerated`   | No longer needed.                                             |

**Before (v0.9.x):**

```typescript
autoRouter({
  virtualModule: true,
  hmr: true,
  dryRun: false
})
```

**After (v0.10.0):**

```typescript
autoRouter() // If you don't need other options
// Or
autoRouter({ log: 'tree' }) // If you want a preview
```

## 📖 Usage Guide

### Page Component Identification Rules

The plugin identifies page components based on the following rules:

#### React Project

- **Page components**: Components with default export (`export default`) in the pages directory
- **Regular components**: Components with named export (`export const`) in the pages directory

#### Vue Project

- **Page components**:
  - Direct child components in the views directory (e.g., `src/views/about.vue`)
  - In nested directories, only `index.vue` is considered a page component (e.g., `src/views/a/b/index.vue`)
- **Regular components**: Non-`index.vue` files in nested directories (e.g., `src/views/a/b.vue`)

### Ignored Directories

The following directory names (plus any directory starting with `.`) are always skipped while scanning `pagesDir` — **pages inside them never become routes**:

| Category                    | Directory names                                                                                                 |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Dependencies / VCS          | `node_modules`, `.git`, `.hg`, `.svn`, `.github`, `.vscode`, `.idea`                                            |
| Build output / test folders | `dist`, `build`, `out`, `.next`, `.nuxt`, `.cache`, `.turbo`, `.vite`, `test`, `tests`, `__tests__`, `__test__` |

The second group has nothing to do with pages, so **skipping one emits a warning** listing the skipped directories (each directory is reported once). Obviously-ignored names such as `node_modules` stay silent.

> The name-based rule cannot be turned off. If you really need pages under a directory called `test` or `build`, rename it (e.g. `views/acceptance/`).

### Route Groups `(group)`

A directory whose name is wrapped in parentheses is a **route group**. It is purely organizational and **does not occupy a URL segment**, so you can group pages without changing their final paths:

```
src/pages/
├── (marketing)/
│   ├── pricing.tsx        → /pricing
│   └── contact.tsx        → /contact
└── order/
    └── (detail)/
        └── [id].tsx       → /order/:id
```

- `(marketing)/pricing.tsx` and a top-level `pricing.tsx` produce **exactly the same** route — same final path, same position in the tree.
- Groups can be nested and may appear at any level: the group segments are stripped first, then the remaining segments form the URL.
- Because the segment is stripped, a group is transparent to duplicate-path detection: `(a)/x` and `(b)/x` both resolve to `/x` and therefore **collide** (the plugin throws a duplicate-path error).

> **⚠️ 404 / notfound must not live inside a group**
>
> `(marketing)/404.tsx` resolves to the not-found path just like a top-level `404.tsx`, but a 404 page inside a group is almost always a mistake. The plugin **throws an error** instead of silently treating it as the global 404 (or clashing with an existing one). Move it to the pages root. This rule applies only to group directories — a normal subdirectory such as `pages/user/404.tsx` keeps its current behavior.

> Group membership is surfaced in the preview only (`log: 'tree'` appends `[group: marketing]`; `log: 'json'` adds a `group` field). It is internal metadata and is **never** written into the generated `routes` array.

A group directory can also hold a `__layout__.tsx`. The layout becomes a container for the group's subtree but, like the group itself, **does not occupy a URL segment** — React emits a **pathless layout route** (a route object without a `path` key). To give it a URL segment, set an explicit `path` in its config (the escape hatch — a literal path; **an empty string throws**, since a pathless container is simply what a group directory already gives you). See [Directory Layouts `__layout__`](#directory-layouts-__layout__).

> **⚠️ Vue: group layouts are not supported**
>
> vue-router requires a `path` on every record; a pathless container can only be written as `path: ''`, and a **top-level** `''` resolves to `/` and shadows the home route (the shell renders, its default child does not). A group never contributes a real directory segment, so the container always ends up at the top level with no parent route to nest it under — the plugin therefore **throws**. Use a layout in a real directory instead (e.g. `user/__layout__.vue`), or give the group layout config an explicit `path` (it will then occupy a segment). React projects are unaffected — pathless layout routes claim no URL there.

### Directory Layouts `__layout__`

A file named `__layout__.tsx` (React) or `__layout__.vue` (Vue) placed inside a directory turns that directory into a **layout container** — a shell component that wraps the directory's entire subtree. Create one by adding the layout file; a matching config file is **optional**:

| Framework | Layout file      | Config file            |
| --------- | ---------------- | ---------------------- |
| React     | `__layout__.tsx` | `__layout__.config.ts` |
| Vue       | `__layout__.vue` | `__layout__.meta.ts`   |

The config is matched by `configPattern` — the default is `/**/*.config.{js,ts,jsx,tsx}`. For Vue, the example below overrides it to `/**/*.meta.ts`.

> **⚠️ Extension caveat**
>
> The React layout config **must** use a glob-matched extension — `.config.ts` or `.config.js`, **not** `.config.tsx`. A `__layout__.config.tsx` will not be picked up.

A `__layout__` file **does not generate its own route**. Instead it attaches a layout component plus layout config to the directory's container node.

**Preserves the index layer (vs `type: 'wrap'`)**

`__layout__` keeps the shell and the page as **two separate files**:

- The shell component (`__layout__.tsx`) and the subtree-level config (`__layout__.config.ts`) land on the **container node**.
- The page's own component (`index.tsx`) and its own `index.config.ts` land on the **index child route**.

`type: 'wrap'` instead hoists the page's extra props onto the parent and swallows the index layer, so shell and page cannot be separated.

**URL segment**

- A normal directory **inherits its URL segment**: `user/__layout__.tsx` → container `path: 'user'`.
- A **group directory** (e.g. `(marketing)/__layout__.tsx`) has no directory-derived segment, so React emits a **pathless layout route** (no `path` key). **Vue cannot express this — see the warning above; the plugin throws.**
- **Escape hatch:** inside a group directory, write an explicit `path` in the layout config to set the URL segment — e.g. `(user)/__layout__.config.ts` with `path: '/user'` behaves just like `user/__layout__`.

Nested groups produce nested containers. The `path` field (including the `[currentPath]` placeholder) works on the container node exactly like `wrap` does today.

**Directory structure**

```
src/pages/
├── __root__.tsx
├── (marketing)/
│   ├── __layout__.tsx
│   ├── pricing.tsx               # → /pricing
│   └── (legal)/
│       ├── __layout__.tsx
│       └── terms.tsx             # → /terms
├── user/
│   ├── __layout__.tsx            # → /user
│   ├── __layout__.config.ts      # subtree-level config (loader / handle / path)
│   ├── index.tsx                 # → /user (optional)
│   └── settings.tsx              # → /user/settings
└── 404.tsx
```

**Generated tree — React**

```tsx
// segment directory: user/__layout__.tsx
{ path: 'user', element: <UserLayout />, /* layout config */,
  children: [ { index: true, element: <UserIndex />, /* page config */ }, { path: 'settings' } ] }
// group directory: (marketing)/__layout__.tsx → pathless
{ element: <MarketingLayout />,
  children: [ { path: 'pricing' }, { element: <LegalLayout />, children: [{ path: 'terms' }] } ] }
```

**Generated tree — Vue**

```ts
// segment directory
{ path: 'user', component: UserLayout, children: [ { path: '', component: UserIndex }, { path: 'settings' } ] }
```

> **Note for Vue:** vue-router has no `index` concept; an exact match on `/user` is expressed by a default child route with an empty `path`.

**Root `__layout__`**

A `__layout__` in the pages root becomes the **root container** and **replaces `__root__`** (top-level `404`/`notfound` nests inside it, exactly as with `__root__`). Root `__layout__` and `__root__` **cannot coexist** — the plugin throws an error. With `keepRoot: true`, `__root__` is kept as a plain route, so there is no conflict.

> **⚠️ Errors**
>
> The plugin throws for:
>
> - **Multiple layout files** resolving to the same directory.
> - A **`type` field** inside a layout config file — a layout is always a shell; remove the field.
> - **`[currentPath]`** inside a layout config in a route group — a group directory has no derived path; use a literal path instead.

**Migration from `type: 'wrap'`**

| Aspect        | `type: 'wrap'`                                   | `__layout__`                                                |
| ------------- | ------------------------------------------------ | ----------------------------------------------------------- |
| URL segment   | Inherits the page's directory (hoisted)          | Inherits the directory; group → pathless                    |
| Shell vs page | One file — the page doubles as the shell         | Two files — `__layout__` shell + page stay separate         |
| Index layer   | Swallowed (index layer removed)                  | **Preserved** (index child route kept)                      |
| Config files  | `index.config.ts` carries both                   | `__layout__.config.ts` (subtree) + `index.config.ts` (page) |
| Status        | Deprecated — works, not recommended for new code | Recommended                                                 |

Migration recipe:

1. Move the shell markup from `index.tsx` into `__layout__.tsx`.
2. Move subtree-level fields (`loader` / `handle` / `path`, etc.) from `index.config.ts` into `__layout__.config.ts` and drop `type: 'wrap'`.
3. Add a new `index.tsx` if you want an exact page at the directory path.
4. If the directory only has children (no page of its own), no new `index.tsx` is needed.

### React Project

#### Install Dependencies

```bash
npm install react-router
```

#### Configure Vite

```typescript
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import autoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [react(), autoRouter()]
})
```

#### Directory Structure

```
src/
├── pages/
│   ├── index.tsx
│   ├── __root__.tsx
│   ├── 404.tsx
│   └── user/
│       ├── index.tsx
│       ├── index.config.ts
│       ├── [id].tsx
│       └── [id].config.ts
```

#### Special Pages

- **`home` page**: Path automatically converted to `/`, used as home route
- **`__root__` page**: Used as root route container, wrapping all other routes. **Deprecated** — superseded by a root-level `__layout__` file (`pages/__layout__.tsx` / `pages/__layout__.vue`), which becomes the root container. `__root__` and `keepRoot` are planned for removal after 0.12.0.
- **`404` or `notfound` page**: Path automatically converted to `/*`, used as the 404 route.
  - When `__root__` is the active root container (the default), the 404 route is nested as the **last child** of the root route, so the 404 page reuses the root layout.
  - Otherwise (no `__root__` page, or `keepRoot: true`), it is a standalone top-level route, not nested under any parent.
- **pages-root `__layout__.tsx`**: A `__layout__` at the pages root acts as the **root container and replaces `__root__`**; the two **must not coexist** (the plugin throws). See [Directory Layouts `__layout__`](#directory-layouts-__layout__)

#### Page Configuration

Inherits from [React Router RouteObject](https://reactrouter.com/start/data/route-object), with the following modifications:

- **Removed**: `Component`, `element`, `children`, `index`
- **Added**: `type?: 'single' | 'wrap'` (deprecated), `asIndex?: boolean`

> **⚠️ Important Note**
>
> Configuration files **must not** use named exports (`export const`, `export function`, etc.). Only `export default` is allowed. If a configuration file contains named exports, the plugin will skip the file and display a warning in the console.

##### type: 'single'

When `type` is set to `single`, the page component will be generated as an independent route:

```typescript
// src/pages/user/index.config.ts
import { defineConfig } from 'virtual:onoxm-auto-router/react'

export default defineConfig({
  type: 'single'
})
```

Generated route structure:

```typescript
// virtual:onoxm-auto-router/react
import type { RouteObject } from 'react-router'
import Pages404 from '../pages/404.tsx'
import Pages from '../pages/index.tsx'
import PagesRoot from '../pages/__root__.tsx'
import PagesUser from '../pages/user/index.tsx'
import PagesUserId from '../pages/user/[id]/index.tsx'

type PageConfig = Partial<
  Omit<
    RouteObject,
    'Component' | 'element' | 'children' | 'lazy' | 'index'
  > & {
    type?: 'single' | 'wrap'
    asIndex?: boolean
    name?: string
  }
>

export const defineConfig = (config: PageConfig) => config

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <PagesRoot />,
    children: [
      {
        path: '/',
        element: <Pages />
      },
      {
        path: '/user',
        children: [
          {
            index: true,
            element: <PagesUser />
          },
          {
            path: ':id',
            action: async () => {},
            loader: async ({ params }) => await { params },
            element: <PagesUserId />
          }
        ]
      },
      {
        path: '/*',
        element: <Pages404 />
      }
    ]
  }
]
```

##### type: 'wrap'

> **⚠️ Deprecated for new code.** `type: 'wrap'` still works unchanged in 0.11.x–0.12.x (no warning, no behavior change), but prefer [directory layouts `__layout__`](#directory-layouts-__layout__) for new code — they preserve the index layer. Removal is planned after 0.12.0.

When `type` is set to `wrap`, the page component will act as a parent route container wrapping its child routes:

```typescript
// src/pages/user/index.config.ts
import { defineConfig } from 'virtual:onoxm-auto-router/react'

export default defineConfig({
  type: 'wrap'
})
```

Generated route structure:

```typescript
// virtual:onoxm-auto-router/react
import type { RouteObject } from 'react-router'
import Pages404 from '../pages/404.tsx'
import Pages from '../pages/index.tsx'
import PagesRoot from '../pages/__root__.tsx'
import PagesUser from '../pages/user/index.tsx'
import PagesUserId from '../pages/user/[id]/index.tsx'

type PageConfig = Partial<
  Omit<
    RouteObject,
    'Component' | 'element' | 'children' | 'lazy' | 'index'
  > & {
    type?: 'single' | 'wrap'
    asIndex?: boolean
    name?: string
  }
>

export const defineConfig = (config: PageConfig) => config

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <PagesRoot />,
    children: [
      {
        path: '/',
        element: <Pages />
      },
      {
        path: '/user',
        element: <PagesUser />,
        children: [
          {
            path: ':id',
            action: async () => {},
            loader: async ({ params }) => await { params },
            element: <PagesUserId />
          }
        ]
      },
      {
        path: '/*',
        element: <Pages404 />
      }
    ]
  }
]
```

##### hydrateFallbackElement / HydrateFallback (React Router lazy mode)

When the page configuration contains `hydrateFallbackElement` or `HydrateFallback`, the plugin automatically switches the page to [React Router's `lazy` mode](https://reactrouter.com/start/data/lazy):

- **No longer generates** `element` field or synchronous `import` statements
- **Instead generates** a `lazy` property that dynamically imports the component module and returns `Component`
- Preserves the original hydrate field for fallback rendering during SSR hydration

In React Router v7, these are **two parallel fields** — you can use either or both:

| Field                    | Type                  | Accepts                       |
| ------------------------ | --------------------- | ----------------------------- |
| `hydrateFallbackElement` | `React.ReactNode`     | JSX element `<Loading />`     |
| `HydrateFallback`        | `React.ComponentType` | Component reference `Loading` |

**Usage 1: hydrateFallbackElement (JSX element)**

The config file extension must be `.config.tsx` or `.config.jsx`:

```tsx
// src/pages/index.config.tsx
import Loading from '../components/Loading'

export default defineConfig({
  hydrateFallbackElement: <Loading />
})
```

**Usage 2: HydrateFallback (component reference)**

```tsx
// src/pages/index.config.ts (component reference works with .ts/.js)
import Loading from '../components/Loading'

export default defineConfig({
  HydrateFallback: Loading
})
```

Generated route structure (both usages produce the same output, differing only in the hydrate field):

```typescript
// virtual:onoxm-auto-router/react
import type { RouteObject } from 'react-router'
import Loading from './components/Loading.tsx'

type PageConfig = Partial<
  Omit<
    RouteObject,
    'Component' | 'element' | 'children' | 'lazy' | 'index'
  > & {
    type?: 'single' | 'wrap'
    asIndex?: boolean
    name?: string
  }
>

export const defineConfig = (config: PageConfig) => config

export const routes: RouteObject[] = [
  {
    path: '/',
    hydrateFallbackElement: <Loading />,  // or HydrateFallback: Loading
    lazy: () => import('./pages/index.tsx').then(m => ({ Component: m.default }))
  }
]
```

**lazy Mode Priority**

| Page Config                                            | Plugin `lazy` Option | Generation Mode                                                     |
| ------------------------------------------------------ | -------------------- | ------------------------------------------------------------------- |
| Contains `hydrateFallbackElement` or `HydrateFallback` | Any value            | React Router `lazy` (highest priority, page-level overrides global) |
| No hydrate config                                      | `true`               | `React.lazy()` + `<Suspense>`                                       |
| No hydrate config                                      | `false`              | Synchronous `import` + `element`                                    |

**Mixed Scenario**

In the same project, routes with hydrate config use React Router `lazy`, while routes without it follow the global `lazy` option (`React.lazy` or synchronous import). The plugin intelligently determines whether to import `{ lazy, Suspense } from 'react'` — when all routes use React Router `lazy`, it is not imported.

> **Note**
>
> - When using `hydrateFallbackElement` with JSX elements, the extension must be `.config.tsx` or `.config.jsx`; when using `HydrateFallback` with component references, the extension can be `.config.ts` or `.config.js`
> - Imports of fallback components (e.g., `Loading`) are automatically collected, deduplicated, and injected into the generated route code
> - Do not use lowercase `hydrateFallback` (this field name does not exist in React Router v7; only `HydrateFallback` with capital H and `hydrateFallbackElement` are recognized)

### Vue Project

#### Install Dependencies

```bash
npm install vue-router
```

#### Configure Vite

```typescript
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import autoRouter from '@onoxm/vite-plugin-auto-router/vue'

export default defineConfig({
  plugins: [
    vue(),
    autoRouter({
      pagesDir: './src/views',
      configPattern: '/**/*.meta.ts'
    })
  ]
})
```

#### Directory Structure

```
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

#### Special Pages

- **`home` page**: Path automatically converted to `/`, used as home route
- **`__root__` page**: Used as root route container, wrapping all other routes. **Deprecated** — superseded by a root-level `__layout__` file (`pages/__layout__.tsx` / `pages/__layout__.vue`), which becomes the root container. `__root__` and `keepRoot` are planned for removal after 0.12.0.
- **`404` or `notfound` page**: Path automatically converted to `/:pathMatch(.*)*`, used as the 404 route.
  - When `__root__` is the active root container (the default), the 404 route is nested as the **last child** of the root route, so the 404 page reuses the root layout.
  - Otherwise (no `__root__` page, or `keepRoot: true`), it is a standalone top-level route, not nested under any parent.
- **views-root `__layout__.vue`**: A `__layout__` at the views root acts as the **root container and replaces `__root__`**; the two **must not coexist** (the plugin throws). See [Directory Layouts `__layout__`](#directory-layouts-__layout__)

#### Page Configuration

Inherits from [Vue Router RouteRecordRaw](https://router.vuejs.org/api/#routerecordraw), with the following modifications:

- **Removed**: `component`, `children`
- **Added**: `type?: 'single' | 'wrap'` (deprecated), `asIndex?: boolean`

> **⚠️ Important Note**
>
> Configuration files **must not** use named exports (`export const`, `export function`, etc.). Only `export default` is allowed. If a configuration file contains named exports, the plugin will skip the file and display a warning in the console.

##### type: 'single'

When `type` is set to `single`, the page component will be generated as an independent route:

```typescript
// src/views/user/index.meta.ts
import { defineConfig } from 'virtual:onoxm-auto-router/vue'

export default defineConfig({
  type: 'single'
})
```

Generated route structure:

```typescript
// virtual:onoxm-auto-router/vue
import type { RouteRecordRaw } from 'vue-router'
import Views404 from '../views/404.vue'
import ViewsHome from '../views/home/index.vue'
import ViewsUser from '../views/user/index.vue'
import ViewsUserId from '../views/user/[id]/index.vue'

type PageConfig = Partial<
  Omit<RouteRecordRaw, 'component' | 'children'> & {
    type?: 'single' | 'wrap'
    asIndex?: boolean
    name?: string
  }
>

export const defineConfig = (config: PageConfig) => config

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: ViewsHome
  },
  {
    path: '/user',
    children: [
      {
        path: '',
        component: ViewsUser
      },
      {
        path: ':id',
        component: ViewsUserId
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    component: Views404
  }
]
```

##### type: 'wrap'

> **⚠️ Deprecated for new code.** `type: 'wrap'` still works unchanged in 0.11.x–0.12.x (no warning, no behavior change), but prefer [directory layouts `__layout__`](#directory-layouts-__layout__) for new code — they preserve the index layer. Removal is planned after 0.12.0.

When `type` is set to `wrap`, the page component will act as a parent route container wrapping its child routes:

```typescript
// src/views/user/index.meta.ts
import { defineConfig } from 'virtual:onoxm-auto-router/vue'

export default defineConfig({
  type: 'wrap'
})
```

Generated route structure:

```typescript
// virtual:onoxm-auto-router/vue
import type { RouteRecordRaw } from 'vue-router'
import Views404 from '../views/404.vue'
import ViewsHome from '../views/home/index.vue'
import ViewsUser from '../views/user/index.vue'
import ViewsUserId from '../views/user/[id]/index.vue'

type PageConfig = Partial<
  Omit<RouteRecordRaw, 'component' | 'children'> & {
    type?: 'single' | 'wrap'
    asIndex?: boolean
    name?: string
  }
>

export const defineConfig = (config: PageConfig) => config

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: ViewsHome
  },
  {
    path: '/user',
    component: ViewsUser,
    children: [
      {
        path: ':id',
        component: ViewsUserId
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    component: Views404
  }
]
```

## ⚙️ Configuration Options

### Plugin Configuration

| Option          | Type                        | Default                          | Description                                                                                                                                                                                                                                                                                                    |
| --------------- | --------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `framework`     | `'react' \| 'vue'`          | `'react'`                        | Framework type (usually determined by the import path; no need to set manually)                                                                                                                                                                                                                                |
| `pagesDir`      | `string`                    | `'./src/pages'`                  | Pages directory                                                                                                                                                                                                                                                                                                |
| `keepHome`      | `boolean`                   | `false`                          | Whether to keep `home` page path                                                                                                                                                                                                                                                                               |
| `keepRoot`      | `boolean`                   | `false`                          | Whether to keep `__root__` page path. **Deprecated** — `keepRoot` only exists to control the deprecated `__root__` behavior and will be removed with it                                                                                                                                                        |
| `lazy`          | `boolean`                   | `true`                           | Whether to enable lazy loading                                                                                                                                                                                                                                                                                 |
| `configPattern` | `string`                    | `'/**/*.config.{js,ts,jsx,tsx}'` | Config file format                                                                                                                                                                                                                                                                                             |
| `log`           | `false \| 'tree' \| 'json'` | `false`                          | Output route preview to console: `'tree'` for readable tree structure, `'json'` for formatted (pretty-printed) JSON. **Deprecated** — use `preset: log.tree` / `log.json`, which print only when routes change                                                                                                 |
| `injectTypes`   | `boolean`                   | `true`                           | Inject the virtual module type reference into `vite-env.d.ts` automatically; set to `false` to never touch your source files                                                                                                                                                                                   |
| `typesDir`      | `string`                    | `undefined` (auto-detect)        | Directory for type files (project-root relative): both `vite-env.d.ts` and `onoxm-auto-router.d.ts` are written here. Explicit config takes precedence; when omitted, the plugin searches upward from `pagesDir` for the nearest `vite-env.d.ts`, then falls back to `src/`. Must stay inside the project root |
| `preset`        | `Preset \| Preset[]`        | `undefined`                      | Emit files from the generated route metadata; see [Route Metadata Output](#route-metadata-output-preset)                                                                                                                                                                                                       |

#### log Usage Example

The `log` option only controls whether the route tree preview is printed to the console. Supports three values:

- `false` (default): no output
- `'tree'`: outputs a readable route tree structure, component list, config imports, and target file path
- `'json'`: outputs formatted (2-space indented) JSON (route tree with resolved component names, config imports, framework, routes file path) — readable in the console, still parseable by tooling

```typescript
autoRouter({
  log: 'tree' // Print a readable route tree to the console
})

// or
autoRouter({
  log: 'json' // Print route info as JSON (pipe to a file or another tool)
})
```

> `log` is deprecated. Prefer the built-in log presets `preset: log.tree` / `log.json` (see [Built-in Log Presets](#built-in-log-presets)). The output is identical, but it is printed only when the route structure changes, so page content edits do not spam the console.

### Virtual Module

Route code is **always** served in-memory via the Vite virtual module `virtual:onoxm-auto-router/react` (or `/vue`). It is **never** written to disk — the only files that can appear are `preset` outputs (e.g. the enhancement packages' type file).

> 🚨 **First-time Setup Required**
>
> During Vite startup the plugin injects `/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />` into `vite-env.d.ts`. If your build script runs `tsc` before `vite build` (e.g., `tsc -b && vite build`), the **first** build may fail because `tsc` cannot resolve `virtual:onoxm-auto-router/*` yet.
>
> **Fix:** Run `vite dev` or `vite build` once to let the plugin update `vite-env.d.ts`, then commit that file. All subsequent builds will work.

Import directly from the virtual module in your app code:

```typescript
// src/router/index.ts
import { createBrowserRouter } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

export const router = createBrowserRouter(routes)
```

Page config files also import `defineConfig` from the virtual module:

```typescript
// src/pages/user/index.config.ts
import { defineConfig } from 'virtual:onoxm-auto-router/react'

export default defineConfig({
  type: 'single'
})
```

**Build & SSR compatibility**

The virtual module works in both `vite dev` and `vite build`, including SSR builds. The virtual module is resolved during the build phase just like regular source files. The generated route code is pure data (no browser API dependencies), so it is compatible with server-side rendering environments. However, the plugin does not provide SSR-specific entry points — for React SSR, users need to use `createStaticRouter` instead of `createBrowserRouter` in their server entry.

**TypeScript type declaration auto-injection**

The virtual module `virtual:onoxm-auto-router/{react|vue}` is an in-memory module with no physical file on disk, so TypeScript cannot resolve its named exports (`routes`, `defineConfig`) by default. To pass TS type checks, the module's type declarations must be referenced from the project.

The plugin package exposes the type declarations via the `./virtual` subpath (`@onoxm/vite-plugin-auto-router/virtual`). When the project is a TypeScript project (i.e., `tsconfig.json` exists), the plugin **silently injects** the following line into `vite-env.d.ts` during Vite's `configResolved` hook (triggered by both dev and build):

```typescript
/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />
```

This line is a base capability and **does not depend on any generated file**: projects without `preset` only get this single line and no extra files.

When an enhancement package is configured (`@onoxm/auto-router-preset-react` / `-vue`), it writes its type augmentation to `onoxm-auto-router.d.ts` in the **types directory** (i.e. `src/onoxm-auto-router.d.ts` in Vite templates). That directory is already inside `tsconfig.include`, so **no** `/// <reference path>` is needed — there is only one layer of reference. The `onoxm-` prefix keeps the generated file from overwriting a same-named file of your own.

How the types directory is resolved (the `vite-env.d.ts` injection and the `onoxm-auto-router.d.ts` output share the same result):

1. **Explicit `typesDir` wins**: when set, only that directory is used and detection is skipped. A path outside the project root throws.
2. Otherwise, search upward from `pagesDir` for the nearest `vite-env.d.ts` (e.g. `src/renderer/pages` hits `src/renderer/vite-env.d.ts` first).
3. If not found upward, fall back to `src/vite-env.d.ts`, then the root `vite-env.d.ts`.
4. If none exists, create `src/vite-env.d.ts` when `src/` is present, otherwise create `vite-env.d.ts` at the project root (flat projects should not get a stray `src/`).

Injection rules:

| Scenario                                                 | Behavior                                                |
| -------------------------------------------------------- | ------------------------------------------------------- |
| `typesDir` configured                                    | Uses `<typesDir>/vite-env.d.ts`, created when missing   |
| `vite-env.d.ts` found upward from `pagesDir`             | Appends to the nearest one                              |
| `src/vite-env.d.ts` already contains the types reference | Skipped, content unchanged (idempotent)                 |
| `src/vite-env.d.ts` exists but lacks the types reference | Appended after a blank line                             |
| Root `vite-env.d.ts` exists but no `src/` one            | Appended to the root file                               |
| Neither exists, `src/` present                           | Creates `src/vite-env.d.ts` with the reference          |
| Neither exists, no `src/`                                | Creates root `vite-env.d.ts` with the reference         |
| Any injection error                                      | Only warns, does not throw, does not block Vite startup |

> Injection rewrites a file that is usually tracked in version control. Set `injectTypes: false` if you would rather keep the plugin away from your source tree — you then declare the virtual module types yourself.

### Route Metadata Output (`preset`)

`preset` turns the generated route metadata into files you own — route manifests, navigation data, type declarations. Route code itself is still served from the virtual module; only what your `preset` returns gets written.

> JS projects (no `tsconfig.json`) cannot consume type declarations, so preset outputs ending in `.d.ts` / `.d.mts` / `.d.cts` are skipped and `references` are not injected. Regular outputs such as JSON or TS source files are still written.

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

`PresetContext` fields:

| Field         | Type               | Description                                                                                                                                                                                                                                               |
| ------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `framework`   | `'react' \| 'vue'` | Current framework                                                                                                                                                                                                                                         |
| `projectRoot` | `string`           | Vite root (absolute)                                                                                                                                                                                                                                      |
| `pagesDir`    | `string`           | Pages directory (project-root relative)                                                                                                                                                                                                                   |
| `typesDir`    | `string`           | Directory for type files (project-root relative): the plugin option `typesDir` when set (explicit config wins), otherwise the detected directory containing `vite-env.d.ts`; empty string at the root. `.d.ts` files written here need no extra reference |
| `routesFile`  | `string`           | Virtual module id (`virtual:onoxm-auto-router/{react\|vue}`)                                                                                                                                                                                              |
| `routes`      | `RouteRecord[]`    | Flat list in route-tree pre-order                                                                                                                                                                                                                         |
| `meta`        | `RouteMeta`        | `paths` / `patterns` / `names` derived from `routes`                                                                                                                                                                                                      |

Each `RouteRecord` describes one route: `path` (dynamic segments in `[id]` form), `name` (defaults to `path`), `params`, optional `index` / `layout` / `notFound`, `componentPath`, `groups`, `layouts`, `parentPath`, and the remaining page `config` (plugin-reserved fields removed).

The callback returns:

| Field        | Description                                                                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `files`      | `{ path, content }[]`, written relative to `projectRoot`                                                                                                                       |
| `references` | Paths appended to `vite-env.d.ts` as `/// <reference path="..." />`; skipped when `injectTypes: false`. Files written into `typesDir` (next to `vite-env.d.ts`) do not need it |

Behavior:

- **Runs only when route metadata changes.** Editing a page component's contents does not re-run the preset; adding/removing pages, changing directories, groups, layouts, `path`, `name`, or page config does.
- **Files are written idempotently.** Identical content is not rewritten, so TypeScript / Vite are not re-triggered on every save.
- **Paths must stay inside `projectRoot`.** Duplicate output paths across presets throw instead of silently overwriting.
- **Arrays run in order**, so a preset list can combine several producers. An empty array is equivalent to omitting `preset` and costs nothing.
- **Errors**: in dev the error is logged and the dev server keeps running; during `vite build` it fails the build. A failed round does not mark the metadata as processed, so the next round retries.
- Commit generated files if your source code imports them.

#### Built-in Log Presets

`log.tree` / `log.json` are special `preset` entries equivalent to the deprecated `log` preview, but printed only when the route structure changes:

```ts
import { log } from '@onoxm/vite-plugin-auto-router/log'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [onoAutoRouter({ preset: log.tree })] // or preset: log.json
})
```

- Output is identical to `log: 'tree'` / `log: 'json'` (tree keeps the plugin prefix; json stays pure JSON).
- They share the same metadata fingerprint gate as presets: **printed only when the route structure changes** — page content edits and repeated startups do not print again.
- They cannot be combined with each other or with the `log` option; conflicts throw.
- Configuring only a log preset writes no files.

#### Typed Navigation (Enhancement Packages)

Typed routes are opt-in through two companion packages. Each exports a `preset` you pass to the plugin, plus a runtime entry for navigation:

| Package                           | Type augmentation                                            | Runtime entry  |
| --------------------------------- | ------------------------------------------------------------ | -------------- |
| `@onoxm/auto-router-preset-react` | `RouteRegistry` used by `Link` / `Navigate` / `useNavigate`  | `./navigation` |
| `@onoxm/auto-router-preset-vue`   | `vue-router`'s `TypesConfig.RouteNamedMap` + `RouteRegistry` | `./navigation` |

```ts
// vite.config.ts
import { preset } from '@onoxm/auto-router-preset-react'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [onoAutoRouter({ preset })]
})
```

```tsx
// app code
import {
  Link,
  Navigate,
  useNavigate
} from '@onoxm/auto-router-preset-react/navigation'
```

- The package root stays Node-safe (only `preset`), so `vite.config.ts` never loads React / react-router or the `virtual:onoxm-auto-router/meta` module.
- `to` accepts a plain string, `{ path, params }`, `{ name, params }`, or react-router's native `{ pathname, search, hash }`. Path patterns use the plugin's own `[id]` syntax.
- `Link` is built on `NavLink`, so `end`, `caseSensitive`, `className` / `style` functions, render-prop `children`, `active` and `aria-current` all behave as native.
- Vue's `RouterLink` already handles active state natively, so installing the Vue preset is enough for typed paths and params. Use `/navigation`'s `Link` only when you need the `[id]` + `params` form.
- If the package is listed in `package.json` but `preset` is not passed, the plugin prints a one-line warning. Runtime entries keep working; only the types fall back to wide types.

### Page Configuration

| Option    | Type                 | Default     | Description                                                                                       |
| --------- | -------------------- | ----------- | ------------------------------------------------------------------------------------------------- |
| `type`    | `'single' \| 'wrap'` | `'single'`  | Route type (deprecated — prefer `__layout__`)                                                     |
| `path`    | `string`             | `undefined` | Route path, supports the `[currentPath]` placeholder; **must not be an empty string** (see below) |
| `asIndex` | `boolean`            | `undefined` | Push this leaf page down into an index child route under its own path (see below)                 |
| `name`    | `string`             | `undefined` | Unique route name; defaults to the resolved path, must be non-empty and unique across all routes  |
| `*`       | `any`                | `any`       | Inherits from router config                                                                       |

#### path Usage Example

Use the `[currentPath]` placeholder to reference the current path when replacing:

```typescript
// src/pages/user/index.config.ts
import { defineConfig } from 'virtual:onoxm-auto-router/react'

export default defineConfig({
  // Replace /user with /users/v2
  path: '/users/v2'
})

// Or use the placeholder to add a suffix to the current path
export default defineConfig({
  // Replace /user with /user/v2
  path: '[currentPath]/v2'
})
```

> **⚠️ An empty `path` throws.** An empty string carries no intent — the route path is always derived from the directory (and a group directory contributes no segment at all), so the value would be dropped downstream either way. The plugin therefore **throws and names the file**, for page configs and `__layout__.config.*` alike. To express "this page occupies no URL segment", use a group directory; to make a page match its own path exactly, use `asIndex: true`; to disable a config file, delete it (config files are optional).

#### asIndex Usage Example

By default a **leaf** page emits `{ path, element }` directly, with no extra index child route. To make a page "own its path while its content sits at the index level", set `asIndex: true` in its config:

```typescript
// src/pages/about.config.ts
import { defineConfig } from 'virtual:onoxm-auto-router/react'

export default defineConfig({
  asIndex: true
})
```

The generated route uses each framework's native shape for an index child route:

```typescript
// React
{ path: '/about', children: [{ index: true, element: About }] }

// Vue
{ path: '/about', children: [{ path: '', component: About }] }
```

Notes:

- **Only meaningful for leaf pages**: a page that already has child routes is split regardless, and `asIndex` does not change the result; `false` is the same as leaving it unset.
- **Misuse throws**: setting it in a `__layout__.config.*` file, or alongside `type: 'wrap'`, raises an error — a layout or wrap page is already a shell, so "push myself down into an index child route" does not apply.
- You **cannot** write `index` directly in a React page config (`index` is react-router's output field, not a config entry, and has been excluded from the writable `PageConfig` fields); use `asIndex` for the same intent.

## 📄 License

MIT
