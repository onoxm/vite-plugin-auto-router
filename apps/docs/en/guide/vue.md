# Vue Projects

## Install dependencies

```bash
npm install vue-router
```

`vue-router` is an **optional peer dependency** of the main plugin; install it only if your app actually imports it.

## Configure Vite

```ts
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

By default, the Vue side keeps React's `pagesDir` (`./src/pages`) and `configPattern` (`/**/*.config.{js,ts,jsx,tsx}`); the example above shows the more common Vue community convention of `views` + `.meta.ts`, so adjust it to your project.

## Consuming routes

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import { routes } from 'virtual:onoxm-auto-router/vue'

export const router = createRouter({
  history: createWebHistory(),
  routes
})
```

## Pages directory

```text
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

The identification rules differ from React: every direct child component is a page, and in nested directories only `index.vue` is a page. See [Pages and Directories](/en/guide/pages).

## Differences from React

| Aspect              | React                                          | Vue                                                                |
| ------------------- | ---------------------------------------------- | ------------------------------------------------------------------ |
| 404 path            | `/*`                                           | `/:pathMatch(.*)*`                                                 |
| Index child route   | `{ index: true }`, no `path`                   | `{ path: '' }`                                                     |
| Page config base    | `RouteObject` (`Component` and others removed) | `RouteRecordRaw` (`component`, `children` removed)                 |
| Group layouts       | Supported; emits a pathless layout route       | **Not supported**; `__layout__` in a pure group directory throws   |
| Default config file | `*.config.{js,ts,jsx,tsx}`                     | Same default; the community commonly overrides it with `*.meta.ts` |

Example output:

```ts
export const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: ViewsHome },
  {
    path: '/user',
    children: [
      { path: '', component: ViewsUser },
      { path: ':id', component: ViewsUserId }
    ]
  },
  { path: '/:pathMatch(.*)*', component: Views404 }
]
```

## Page config

Page config inherits from Vue Router's `RouteRecordRaw`, with `component`, `children` removed and `type`, `asIndex`, `name` added. See [Page Config](/en/reference/page-config) for field details.

## Next steps

- [Typed Navigation](/en/guide/typed-navigation): typed routes on the Vue side built on `vue-router`, giving `RouterLink` completions out of the box
