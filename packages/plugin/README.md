# @onoxm/vite-plugin-auto-router

A Vite plugin that generates React or Vue route files from your `src/pages` directory structure. Routes are served in-memory as a virtual module and never written to disk.

English | [中文](./README.zh-CN.md)

📖 **Full documentation: https://onoxm.github.io/vite-plugin-auto-router/en/**

## ✨ Features

- **Convention-based routing** — the directory tree is the route tree, no hand-written route table
- **Two frameworks** — React (react-router v7) and Vue (vue-router 4.4+) share one set of directory conventions
- **Dynamic routes** — `[id]` syntax, including multi-segment and nested params
- **Route groups** — `(group)` directories organize files without occupying a URL segment
- **Directory layouts** — a `__layout__` file turns a directory into a shell that wraps its subtree while preserving the index layer
- **Nothing written to disk** — routes are always provided by `virtual:onoxm-auto-router/{react|vue}`, with HMR out of the box
- **Type safety** — the virtual module type reference is injected into `vite-env.d.ts`; optional enhancement packages add typed `Link` / `useNavigate` / `resolveTarget`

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
import { createBrowserRouter, RouterProvider } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

const router = createBrowserRouter(routes)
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

`./src/pages` is scanned by default; change it with `pagesDir` (Vue projects often use `./src/views` together with `configPattern: '/**/*.meta.ts'`).

## 📚 Documentation

| Topic                     | Link                                                                         |
| ------------------------- | ---------------------------------------------------------------------------- |
| Getting started           | https://onoxm.github.io/vite-plugin-auto-router/en/guide/getting-started     |
| Pages and directories     | https://onoxm.github.io/vite-plugin-auto-router/en/guide/pages               |
| Route groups              | https://onoxm.github.io/vite-plugin-auto-router/en/guide/route-groups        |
| Directory layouts         | https://onoxm.github.io/vite-plugin-auto-router/en/guide/layouts             |
| React projects            | https://onoxm.github.io/vite-plugin-auto-router/en/guide/react               |
| Vue projects              | https://onoxm.github.io/vite-plugin-auto-router/en/guide/vue                 |
| Typed navigation          | https://onoxm.github.io/vite-plugin-auto-router/en/guide/typed-navigation    |
| Plugin options            | https://onoxm.github.io/vite-plugin-auto-router/en/reference/options         |
| Virtual modules and types | https://onoxm.github.io/vite-plugin-auto-router/en/reference/virtual-modules |
| Page config               | https://onoxm.github.io/vite-plugin-auto-router/en/reference/page-config     |
| `preset` output           | https://onoxm.github.io/vite-plugin-auto-router/en/reference/preset          |
| Migration                 | https://onoxm.github.io/vite-plugin-auto-router/en/migration/                |
| Changelog                 | https://onoxm.github.io/vite-plugin-auto-router/en/changelog                 |

## 📦 Related packages

Type enhancement is optional — the plugin does not depend on these:

| Package                           | Description                                                           |
| --------------------------------- | --------------------------------------------------------------------- |
| `@onoxm/auto-router-preset-react` | Typed `Link` / `Navigate` / `useNavigate` / `resolveTarget` for React |
| `@onoxm/auto-router-preset-vue`   | Same API for Vue, fully forwarding `RouterLink` props and slots       |

## 📄 License

MIT
