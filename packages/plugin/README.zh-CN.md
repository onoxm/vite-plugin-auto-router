# @onoxm/vite-plugin-auto-router

一个用于自动生成 React 或 Vue 路由文件的 Vite 插件。按 `src/pages` 的目录结构生成路由树，路由通过虚拟模块在内存中提供，不写入磁盘。

[English](./README.md) | 中文

📖 **完整文档：https://onoxm.github.io/vite-plugin-auto-router/**

## ✨ 特性

- **约定式路由**：目录结构即路由树，无需手写路由表
- **双框架**：React（react-router v7）与 Vue（vue-router 4.4+）共用一套目录约定
- **动态路由**：`[id]` 语法，支持多段与嵌套
- **路由分组**：`(group)` 目录只用于组织文件，不占用 URL 段
- **目录布局**：`__layout__` 文件把目录变成包裹整棵子树的壳组件，并保留 index 层
- **零落盘**：路由始终由 `virtual:onoxm-auto-router/{react|vue}` 提供，HMR 开箱即用
- **类型安全**：自动向 `vite-env.d.ts` 注入类型引用；可选增强包提供类型化 `Link` / `useNavigate` / `resolveTarget`

## 🚀 安装

```bash
npm install -D @onoxm/vite-plugin-auto-router
```

## ⚡ 快速开始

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

## 📁 目录约定

```
src/pages/
├── index.tsx            → /
├── 404.tsx              → /*（404 路由）
├── user/
│   ├── index.tsx        → /user
│   ├── index.config.ts  → 该页面的路由配置
│   └── [id].tsx         → /user/:id
└── (marketing)/
    └── pricing.tsx      → /pricing（分组不占 URL 段）
```

| 约定                 | 说明                                      |
| -------------------- | ----------------------------------------- |
| `index`              | 目录首页                                  |
| `[param]`            | 动态路由段                                |
| `(group)`            | 路由分组，不占 URL 段；分组内不能放 404   |
| `__layout__`         | 目录布局容器，保留 index 层               |
| `404` / `notfound`   | 404 路由，位于 pages 根目录               |
| `*.config.{js,ts,…}` | 页面 / 布局配置，用 `export default` 导出 |

默认扫描 `./src/pages`，可用 `pagesDir` 修改（Vue 项目常用 `./src/views`，配合 `configPattern: '/**/*.meta.ts'`）。

## 📚 文档

| 内容                | 链接                                                                      |
| ------------------- | ------------------------------------------------------------------------- |
| 快速开始            | https://onoxm.github.io/vite-plugin-auto-router/guide/getting-started     |
| 页面与目录          | https://onoxm.github.io/vite-plugin-auto-router/guide/pages               |
| 路由分组            | https://onoxm.github.io/vite-plugin-auto-router/guide/route-groups        |
| 目录布局            | https://onoxm.github.io/vite-plugin-auto-router/guide/layouts             |
| React 项目          | https://onoxm.github.io/vite-plugin-auto-router/guide/react               |
| Vue 项目            | https://onoxm.github.io/vite-plugin-auto-router/guide/vue                 |
| 类型安全导航        | https://onoxm.github.io/vite-plugin-auto-router/guide/typed-navigation    |
| 插件选项            | https://onoxm.github.io/vite-plugin-auto-router/reference/options         |
| 虚拟模块与类型注入  | https://onoxm.github.io/vite-plugin-auto-router/reference/virtual-modules |
| 页面配置            | https://onoxm.github.io/vite-plugin-auto-router/reference/page-config     |
| `preset` 元信息输出 | https://onoxm.github.io/vite-plugin-auto-router/reference/preset          |
| 版本迁移            | https://onoxm.github.io/vite-plugin-auto-router/migration/                |
| 更新日志            | https://onoxm.github.io/vite-plugin-auto-router/changelog                 |

## 📦 相关包

类型增强是可选能力，主包不依赖它们：

| 包                                | 说明                                                                 |
| --------------------------------- | -------------------------------------------------------------------- |
| `@onoxm/auto-router-preset-react` | React 侧类型化 `Link` / `Navigate` / `useNavigate` / `resolveTarget` |
| `@onoxm/auto-router-preset-vue`   | Vue 侧同名 API，完整透传 `RouterLink` 的属性与插槽                   |

## 📄 License

MIT
