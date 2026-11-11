# React 项目

## 安装依赖

```bash
npm install react-router
```

`react-router` 在主插件里是**可选 peer 依赖**，只有应用真的 import 它时才需要安装。

## 配置 Vite

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import autoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [react(), autoRouter()]
})
```

## 消费路由

```ts
// src/router/index.ts
import { createBrowserRouter } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

export const router = createBrowserRouter(routes)
```

## 页面目录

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

页面组件必须使用默认导出，具名导出的组件会被当作普通模块，不生成路由。详见[页面与目录](/guide/pages)。

## 懒加载

`lazy` 选项默认开启。开启时生成 `React.lazy()` + `<Suspense>`，关闭时生成同步 `import` + `element`。

### hydrateFallbackElement / HydrateFallback

当页面配置中包含 `hydrateFallbackElement` 或 `HydrateFallback` 字段时，插件会自动把该页面切换为 [React Router 的 `lazy` 模式](https://reactrouter.com/start/data/lazy)：

- **不再生成** `element` 字段和同步 `import` 语句；
- **改为生成** `lazy` 属性，动态导入组件模块并返回 `Component`；
- 保留原 hydrate 字段，用于 SSR hydration 阶段的占位渲染。

React Router v7 中这两个是**并行字段**，可任选其一或同时使用：

| 字段                     | 类型                  | 接收值                 |
| ------------------------ | --------------------- | ---------------------- |
| `hydrateFallbackElement` | `React.ReactNode`     | JSX 元素 `<Loading />` |
| `HydrateFallback`        | `React.ComponentType` | 组件引用 `Loading`     |

::: code-group

```tsx [hydrateFallbackElement]
// src/pages/index.config.tsx —— 扩展名必须是 .tsx / .jsx
import Loading from '../components/Loading'

export default defineConfig({
  hydrateFallbackElement: <Loading />
})
```

```tsx [HydrateFallback]
// src/pages/index.config.ts —— 组件引用可用 .ts / .js
import Loading from '../components/Loading'

export default defineConfig({
  HydrateFallback: Loading
})
```

:::

两种用法生成结果相同，仅 hydrate 字段不同：

```ts
export const routes: RouteObject[] = [
  {
    path: '/',
    hydrateFallbackElement: <Loading />, // 或 HydrateFallback: Loading
    lazy: () => import('./pages/index.tsx').then(m => ({ Component: m.default }))
  }
]
```

### lazy 模式优先级

| 页面配置                                         | 插件 `lazy` 选项 | 该页面的生成模式                                  |
| ------------------------------------------------ | ---------------- | ------------------------------------------------- |
| 含 `hydrateFallbackElement` 或 `HydrateFallback` | 任意值           | React Router `lazy`（最高优先级，页面级覆盖全局） |
| 无 hydrate 配置                                  | `true`           | `React.lazy()` + `<Suspense>`                     |
| 无 hydrate 配置                                  | `false`          | 同步 `import` + `element`                         |

### 混合场景

同一项目中，配置了 hydrate 的路由走 React Router `lazy`，未配置的路由按全局 `lazy` 选项走 `React.lazy` 或同步 import。插件会判断是否需要引入 `import { lazy, Suspense } from 'react'`——当所有路由都走 React Router `lazy` 时不会引入。

::: warning 注意

- 使用 `hydrateFallbackElement` + JSX 元素时，扩展名必须为 `.config.tsx` 或 `.config.jsx`；
- 使用 `HydrateFallback` + 组件引用时，扩展名可为 `.config.ts` 或 `.config.js`；
- fallback 组件（如 `Loading`）的 import 会自动收集、去重后注入生成的路由代码；
- 不要使用小写 `hydrateFallback`——React Router v7 只识别 `HydrateFallback` 与 `hydrateFallbackElement`。
  :::

## 页面配置

页面配置继承自 React Router 的 `RouteObject`，移除 `Component`、`element`、`children`、`index`，并新增 `type`、`asIndex`、`name`。字段细节见[页面配置](/reference/page-config)。

## 下一步

- [类型安全导航](/guide/typed-navigation)：让 `Link` / `useNavigate` 获得路径与参数补全
