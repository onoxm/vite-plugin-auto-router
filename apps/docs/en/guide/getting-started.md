# Getting Started

## Requirements

| Dependency     | Version requirement                      |
| -------------- | ---------------------------------------- |
| Node.js        | `^20.19.0` or `>=22.12.0`                |
| Vite           | `^6.0.0`, `^7.0.0` or `^8.0.0`           |
| `react-router` | `^7.0.0` (React projects, optional peer) |
| `vue-router`   | `^4.0.0` (Vue projects, optional peer)   |

The main plugin treats both frameworks' router libraries as **optional peer dependencies**: only projects that actually import them need to install them.

## Install

::: code-group

```bash [npm]
npm install -D @onoxm/vite-plugin-auto-router
```

```bash [pnpm]
pnpm add -D @onoxm/vite-plugin-auto-router
```

```bash [yarn]
yarn add -D @onoxm/vite-plugin-auto-router
```

:::

## Set up a React project

::: code-group

```bash [npm]
npm install react-router
```

```bash [pnpm]
pnpm add react-router
```

:::

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import autoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [react(), autoRouter()]
})
```

The pages directory defaults to `./src/pages`; put a home page in it:

```tsx
// src/pages/index.tsx
export default function Home() {
  return <h1>Home</h1>
}
```

Then consume the `routes` export of the virtual module in your app entry:

```ts
// src/router/index.ts
import { createBrowserRouter } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

export const router = createBrowserRouter(routes)
```

## Set up a Vue project

::: code-group

```bash [npm]
npm install vue-router
```

```bash [pnpm]
pnpm add vue-router
```

:::

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import autoRouter from '@onoxm/vite-plugin-auto-router/vue'

export default defineConfig({
  plugins: [vue(), autoRouter()]
})
```

Vue projects usually keep pages in `src/views`, which you can override with `pagesDir`:

```ts
autoRouter({
  pagesDir: './src/views',
  configPattern: '/**/*.meta.ts'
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

## Type-check issues on the first run

During Vite's `configResolved` phase, the plugin injects the following line into `vite-env.d.ts`:

```ts
/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />
```

If your build script runs `tsc` first, such as `tsc -b && vite build`, the **first** build fails because TypeScript cannot see the virtual module declarations yet. The fix is to run `vite dev` or `vite build` once so the plugin writes the declaration file, then commit that file to version control.

To keep the plugin out of your source tree, set `injectTypes: false` and declare the virtual module types yourself.

## Next steps

- [Pages and Directories](/en/guide/pages): page identification rules, special pages, ignored directories
- [Route Groups](/en/guide/route-groups): organize pages with `(group)` without affecting paths
- [Directory Layouts](/en/guide/layouts): wrap a subtree with `__layout__`
- [Typed Navigation](/en/guide/typed-navigation): enable path and param completions
