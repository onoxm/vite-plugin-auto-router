# @onoxm/vite-plugin-auto-router

A Vite plugin that turns your `src/pages` directory into a React or Vue route tree. Routes are served in memory as a virtual module and never written to disk.

English | [中文](https://onoxm.github.io/vite-plugin-auto-router/)

Documentation: https://onoxm.github.io/vite-plugin-auto-router/en/

## ✨ Features

- **Convention-based routing** — the directory tree is the route tree
- **React and Vue** — react-router v7 and vue-router 4.4+ share the same conventions
- **Dynamic routes, groups, layouts** — `[id]`, `(group)`, `+layout`
- **Inline page config (opt-in)** — keep small configs next to the page with `export const routeConfig`
- **Nothing written to disk** — import `routes` from `virtual:onoxm-auto-router/{react|vue}`, with HMR out of the box
- **Type safety** — types are injected into `vite-env.d.ts`; optional presets add typed `Link` / `useNavigate` / `resolveTarget`

## 🚀 Installation

```bash
npm install -D @onoxm/vite-plugin-auto-router
```

## ⚡ Quick start

### React

```bash
npm install react-router
```

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import autoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [react(), autoRouter()]
})
```

```tsx
// src/main.tsx
import { createBrowserRouter } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

export const router = createBrowserRouter(routes)
```

### Vue

```bash
npm install vue-router
```

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import autoRouter from '@onoxm/vite-plugin-auto-router/vue'

export default defineConfig({
  plugins: [vue(), autoRouter()]
})
```

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import { routes } from 'virtual:onoxm-auto-router/vue'

export const router = createRouter({
  history: createWebHistory(),
  routes
})
```

## 📁 Directory conventions

```
src/pages/
├── index.tsx            → /
├── 404.tsx              → /* (404 route)
├── user/
│   ├── index.tsx        → /user
│   ├── index.config.ts  → route config for this page
│   └── [id].tsx         → /user/:id
└── (marketing)/
    └── pricing.tsx      → /pricing (groups add no URL segment)
```

| Convention           | Meaning                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| `index`              | Directory index page                                                                               |
| `[param]`            | Dynamic route segment                                                                              |
| `(group)`            | Route group, adds no URL segment; cannot contain a 404                                             |
| `+layout`            | Directory layout container, keeps the index layer (old `__layout__` is deprecated, removed in 1.0) |
| `404` / `notfound`   | 404 route, placed at the pages root                                                                |
| `*.config.{js,ts,…}` | Page / layout config, exported with `export default`                                               |

`./src/pages` is scanned by default; change it with `pagesDir` (Vue projects often use `./src/views`).

## 📝 Inline page config (optional)

Enable it with the `routeConfig` plugin option, then export a config object from the page itself:

```ts
// vite.config.ts
autoRouter({ routeConfig: true }) // true → "routeConfig", or a custom export name
```

```tsx
// src/pages/about.tsx
import type { RouteConfig } from 'virtual:onoxm-auto-router/react'

export const routeConfig: RouteConfig = {
  path: '/about-us',
  asIndex: true
}

export default function About() {
  // ...
}
```

In Vue, write it in a plain `<script lang="ts">` block — `<script setup>` cannot contain `export`. An inline config may only use literals, imported bindings, and globals; referencing a top-level definition declared in the same file throws (use a `*.config.*` file when the config needs local helpers). The export is stripped from the page module before framework compilation, so do not reference `routeConfig` inside the component. See the [pages guide](https://onoxm.github.io/vite-plugin-auto-router/en/guide/pages) for the full rules.

For larger configs, move the object into its own module and import it: `import routeConfig from './detail.route'` + `export { routeConfig }`. The generated route file copies the import and references that binding; the plugin only reads `path` / `name` / `asIndex` / `type` from the module at build time, and they must be static literals.

To convert an existing project, enable `migrateConfig` together with `routeConfig`: each paired `*.config.*` is moved into the page and deleted, and a `defineConfig(...)` wrapper is removed (a source from the virtual module becomes `import type { RouteConfig }` + `export const routeConfig: RouteConfig = {...}`). Use `migrateConfig: 'dry-run'` to preview the rewrites without touching any file, or the object form `migrateConfig: { configPattern: '/**/*.config.{js,ts,jsx,tsx}', dryRun: true }` to scan a custom glob. Files that cannot be inlined losslessly are skipped with a warning and left untouched. `migrateConfig` also works on its own: without `routeConfig` it only renames legacy `__layout__.*` and the pages-root `__root__.*` to `+layout.*`.

## 📦 Typed navigation (optional)

`@onoxm/auto-router-preset-react` and `@onoxm/auto-router-preset-vue` add typed `Link`, `Navigate`, `useNavigate` and `resolveTarget`. The plugin does not depend on them.

## 📄 License

MIT
