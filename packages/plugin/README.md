# @onoxm/vite-plugin-auto-router

A Vite plugin that turns your `src/pages` directory into a React or Vue route tree. Routes are served in memory as a virtual module and never written to disk.

English | [中文](https://onoxm.github.io/vite-plugin-auto-router/)

Documentation: https://onoxm.github.io/vite-plugin-auto-router/en/

## ✨ Features

- **Convention-based routing** — the directory tree is the route tree
- **React and Vue** — react-router v7 and vue-router 4.4+ share the same conventions
- **Dynamic routes, groups, layouts** — `[id]`, `(group)`, `__layout__`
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

| Convention           | Meaning                                                |
| -------------------- | ------------------------------------------------------ |
| `index`              | Directory index page                                   |
| `[param]`            | Dynamic route segment                                  |
| `(group)`            | Route group, adds no URL segment; cannot contain a 404 |
| `__layout__`         | Directory layout container, keeps the index layer      |
| `404` / `notfound`   | 404 route, placed at the pages root                    |
| `*.config.{js,ts,…}` | Page / layout config, exported with `export default`   |

`./src/pages` is scanned by default; change it with `pagesDir` (Vue projects often use `./src/views`).

## 📦 Typed navigation (optional)

`@onoxm/auto-router-preset-react` and `@onoxm/auto-router-preset-vue` add typed `Link`, `Navigate`, `useNavigate` and `resolveTarget`. The plugin does not depend on them.

## 📄 License

MIT
