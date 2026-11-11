# React Projects

## Install dependencies

```bash
npm install react-router
```

`react-router` is an **optional peer dependency** of the main plugin; install it only if your app actually imports it.

## Configure Vite

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import autoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [react(), autoRouter()]
})
```

## Consuming routes

```ts
// src/router/index.ts
import { createBrowserRouter } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

export const router = createBrowserRouter(routes)
```

## Pages directory

```text
src/
├── pages/
│   ├── index.tsx
│   ├── 404.tsx
│   └── user/
│       ├── index.tsx
│       ├── index.config.ts
│       ├── [id].tsx
│       └── [id].config.ts
```

Page components must use a default export; components with a named export are treated as regular modules and generate no route. See [Pages and Directories](/en/guide/pages).

## Lazy loading

The `lazy` option is enabled by default. When enabled, the plugin generates `React.lazy()` + `<Suspense>`; when disabled, it generates a synchronous `import` + `element`.

### hydrateFallbackElement / HydrateFallback

When the page config contains a `hydrateFallbackElement` or `HydrateFallback` field, the plugin automatically switches that page to [React Router's `lazy` mode](https://reactrouter.com/start/data/lazy):

- **No longer generates** the `element` field or a synchronous `import` statement;
- **Instead generates** a `lazy` property that dynamically imports the component module and returns `Component`;
- Keeps the original hydrate field for fallback rendering during SSR hydration.

In React Router v7 these are **parallel fields**; use either or both:

| Field                    | Type                  | Accepts                       |
| ------------------------ | --------------------- | ----------------------------- |
| `hydrateFallbackElement` | `React.ReactNode`     | JSX element `<Loading />`     |
| `HydrateFallback`        | `React.ComponentType` | Component reference `Loading` |

::: code-group

```tsx [hydrateFallbackElement]
// src/pages/index.config.tsx — the extension must be .tsx / .jsx
import Loading from '../components/Loading'

export default defineConfig({
  hydrateFallbackElement: <Loading />
})
```

```tsx [HydrateFallback]
// src/pages/index.config.ts — component references work with .ts / .js
import Loading from '../components/Loading'

export default defineConfig({
  HydrateFallback: Loading
})
```

:::

Both usages produce the same output, differing only in the hydrate field:

```ts
export const routes: RouteObject[] = [
  {
    path: '/',
    hydrateFallbackElement: <Loading />, // or HydrateFallback: Loading
    lazy: () => import('./pages/index.tsx').then(m => ({ Component: m.default }))
  }
]
```

### lazy mode priority

| Page config                                            | Plugin `lazy` option | Generation mode for that page                                       |
| ------------------------------------------------------ | -------------------- | ------------------------------------------------------------------- |
| Contains `hydrateFallbackElement` or `HydrateFallback` | Any value            | React Router `lazy` (highest priority, page-level overrides global) |
| No hydrate config                                      | `true`               | `React.lazy()` + `<Suspense>`                                       |
| No hydrate config                                      | `false`              | Synchronous `import` + `element`                                    |

### Mixed scenario

In the same project, routes with hydrate config use React Router `lazy`, while routes without it follow the global `lazy` option (`React.lazy` or synchronous import). The plugin decides whether `import { lazy, Suspense } from 'react'` is needed — it is omitted when all routes use React Router `lazy`.

::: warning Note

- When using `hydrateFallbackElement` with a JSX element, the extension must be `.config.tsx` or `.config.jsx`;
- When using `HydrateFallback` with a component reference, the extension can be `.config.ts` or `.config.js`;
- Imports of fallback components (such as `Loading`) are collected automatically, deduplicated, and injected into the generated route code;
- Do not use lowercase `hydrateFallback` — React Router v7 only recognizes `HydrateFallback` and `hydrateFallbackElement`.
  :::

## Page config

Page config inherits from React Router's `RouteObject`, with `Component`, `element`, `children`, `index` removed and `type`, `asIndex`, `name` added. See [Page Config](/en/reference/page-config) for field details.

## Next steps

- [Typed Navigation](/en/guide/typed-navigation): give `Link` / `useNavigate` path and param completions
