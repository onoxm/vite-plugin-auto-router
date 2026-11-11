# Vue 项目

## 安装依赖

```bash
npm install vue-router
```

`vue-router` 在主插件里是**可选 peer 依赖**，只有应用真的 import 它时才需要安装。

## 配置 Vite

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

Vue 侧默认沿用 React 的 `pagesDir`（`./src/pages`）与 `configPattern`（`/**/*.config.{js,ts,jsx,tsx}`），上面演示的是 Vue 社区更常见的 `views` + `.meta.ts` 约定，按项目调整即可。

## 消费路由

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import { routes } from 'virtual:onoxm-auto-router/vue'

export const router = createRouter({
  history: createWebHistory(),
  routes
})
```

## 页面目录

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

页面判定规则与 React 不同：直接子组件都是页面，嵌套目录中只有 `index.vue` 是页面。详见[页面与目录](/guide/pages)。

## 与 React 侧的差异

| 维度         | React                                    | Vue                                              |
| ------------ | ---------------------------------------- | ------------------------------------------------ |
| 404 路径     | `/*`                                     | `/:pathMatch(.*)*`                               |
| index 子路由 | `{ index: true }`，无 `path`             | `{ path: '' }`                                   |
| 页面配置继承 | `RouteObject`（移除 `Component` 等字段） | `RouteRecordRaw`（移除 `component`、`children`） |
| 分组布局     | 支持，生成无 path 的布局路由             | **不支持**，纯分组目录中的 `__layout__` 直接报错 |
| 配置文件默认 | `*.config.{js,ts,jsx,tsx}`               | 同一默认值，社区常用 `*.meta.ts` 覆盖            |

生成结果示例：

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

## 页面配置

页面配置继承自 Vue Router 的 `RouteRecordRaw`，移除 `component`、`children`，并新增 `type`、`asIndex`、`name`。字段细节见[页面配置](/reference/page-config)。

## 下一步

- [类型安全导航](/guide/typed-navigation)：Vue 侧基于 `vue-router` 的类型化路由，`RouterLink` 直接获得补全
