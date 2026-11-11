---
layout: home

hero:
  name: ono auto router
  text: 一份页面目录，两套框架路由
  tagline: 为 React 与 Vue 自动生成路由的 Vite 插件：约定式页面、路由分组、目录布局、类型安全导航
  actions:
    - theme: brand
      text: 快速开始
      link: /guide/getting-started
    - theme: alt
      text: 配置参考
      link: /reference/options

features:
  - title: 约定式页面
    details: 目录即路由。home、404、[id]、(group)、__layout__ 全部由文件名与目录名表达，不再手写路由表。
  - title: 双框架一致
    details: React 与 Vue 共用同一套约定与配置项，两个增强包的导航 API 也保持一致。
  - title: 仅虚拟模块
    details: 路由代码始终由 virtual:onoxm-auto-router/{react|vue} 在内存中提供，不写入磁盘。
  - title: 类型安全导航
    details: 可选的增强包生成路由元信息，让 Link 与 useNavigate 的路径、参数、命名路由都获得补全与校验。
  - title: 零配置热更新
    details: 新增、删除、改名页面即时反映到路由树，无需重启开发服务器。
  - title: 渐进迁移
    details: "type: 'wrap' 与 __root__ 仍可使用，可以按目录逐步迁移到 __layout__。"
---

## 它解决什么

页面数量增长后，手写路由表会变成纯粹的噪声：新增一个页面要改一处 import、一处路由对象，路径与目录结构还会逐渐失配。这个插件把「目录结构」当作唯一事实来源，构建期生成路由，并在页面配置里保留接入 React Router / Vue Router 原生字段的能力。

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import autoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [react(), autoRouter()]
})
```

```ts
// src/router/index.ts
import { createBrowserRouter } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

export const router = createBrowserRouter(routes)
```

## 包结构

| 包                                | 用途                                                         |
| --------------------------------- | ------------------------------------------------------------ |
| `@onoxm/vite-plugin-auto-router`  | 主插件，生成路由代码与虚拟模块                               |
| `@onoxm/auto-router-preset-react` | 可选：React 的类型生成与 `Link` / `Navigate` / `useNavigate` |
| `@onoxm/auto-router-preset-vue`   | 可选：Vue 的类型生成与 `Link` / `useNavigate`                |

## 从这里开始

- 第一次使用：[快速开始](/guide/getting-started)
- 想了解目录约定：[页面与目录](/guide/pages)、[路由分组](/guide/route-groups)、[目录布局](/guide/layouts)
- 想开启路径补全：[类型安全导航](/guide/typed-navigation)
- 从旧版本升级：[版本迁移](/migration/)
