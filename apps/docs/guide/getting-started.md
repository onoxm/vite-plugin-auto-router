# 快速开始

## 环境要求

| 依赖           | 版本要求                          |
| -------------- | --------------------------------- |
| Node.js        | `^20.19.0` 或 `>=22.12.0`         |
| Vite           | `^6.0.0`、`^7.0.0` 或 `^8.0.0`    |
| `react-router` | `^7.0.0`（React 项目，可选 peer） |
| `vue-router`   | `^4.0.0`（Vue 项目，可选 peer）   |

主插件对两个框架的路由库都是**可选 peer 依赖**：只有真正 import 它的项目才需要安装。

## 安装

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

## 接入 React 项目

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

页面目录默认为 `./src/pages`，在其中放一个首页：

```tsx
// src/pages/index.tsx
export default function Home() {
  return <h1>Home</h1>
}
```

然后在应用入口消费虚拟模块导出的 `routes`：

```ts
// src/router/index.ts
import { createBrowserRouter } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

export const router = createBrowserRouter(routes)
```

## 接入 Vue 项目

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

Vue 项目通常把页面放在 `src/views`，可通过 `pagesDir` 覆盖：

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

## 首次运行的类型检查问题

插件会在 Vite 启动的 `configResolved` 阶段，把下面这一行注入 `vite-env.d.ts`：

```ts
/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />
```

如果构建脚本是 `tsc -b && vite build` 这种**先跑 tsc** 的顺序，**第一次**构建会因为 TypeScript 还看不到虚拟模块的声明而失败。解决办法是先单独跑一次 `vite dev` 或 `vite build`，让插件写入声明文件，再把该文件提交到版本控制。

不想让插件改你的源码树时，设置 `injectTypes: false`，并自行声明虚拟模块类型。

## 下一步

- [页面与目录](/guide/pages)：页面判定规则、特殊页面、被忽略的目录
- [路由分组](/guide/route-groups)：用 `(group)` 组织页面而不影响路径
- [目录布局](/guide/layouts)：用 `__layout__` 包裹子树
- [类型安全导航](/guide/typed-navigation)：开启路径与参数补全
