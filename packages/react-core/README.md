# React Auto Router 动态路由示例项目

本项目提供了一个基于 React、TypeScript、React Router 和 Vite，实现了动态路由配置的库。

## 🧭 React Auto Router 使用说明

### 📁 目录结构

```bash
src/
└── router/
    ├── index.ts       # 路由入口（可选）
    ├── router.tsx     # 路由构建逻辑
    ├── types.ts       # 类型定义文件
    └── utils.ts       # 工具函数
```

### 🚀 功能概述

该项目实现了基于 `react-router` 的动态路由配置系统，具备以下核心能力：

- 自动扫描页面组件并生成路由配置
- 支持懒加载与自定义加载组件
- 支持嵌套路由自动构建（包括静态路径如 `/user/id` 和动态参数路径如 `/user/:id`）
- 路由路径自动转换（如 `[id]` → `:id`）
- 防止重复路径定义
- 根路由处理（最多一个）

### 🛠️ 路由构建流程

1. **扫描页面模块**
   - 使用 `import.meta.glob` 扫描 `@/pages/**/index.ts(x)` 和 `@/pages/**/page.ts`
   - `pagesString`: 页面组件路径映射
   - `pagesModule`: 页面配置对象（包含 `loader`, `action`, `Component`, `loading` 等）

2. **格式化页面模块**
   - 将页面模块转化为标准的 `RouteObject` 格式
   - 自动处理路径格式（如 `/root` → `/`、`/notFound` → `/*`）

3. **构建路由树**
   - 按路径长度排序，构造父子级关系
   - 支持静态路径和动态参数路径的统一处理
   - 移除空的 `children` 字段
   - 处理根路由（最多一个）

4. **导出最终路由配置**
   - 通过 `createBrowserRouter` 创建路由器实例
   - 提供 `<RouterAutoProvider>` 组件用于挂载路由

### 📦 路由配置说明

#### 1. 页面目录结构示例

```
src/pages/
├── about/
│   ├── index.tsx      # 页面组件
│   └── page.ts        # 页面配置（可选）
└── user/
    ├── index.tsx
    └── page.ts
```

#### 2. 页面配置 (`page.ts` 示例)

```ts
// src/pages/user/page.ts
export default {
  loader: async () => {
    // 加载前数据预取
    return { data: 'user' };
  },
  action: async ({ request }) => {
    // 表单提交处理
    const formData = await request.formData();
    return formData;
  },
  loading: () => <div>Loading...</div>, // 可选：自定义加载组件
};
```

#### 3. 路径自动转换规则

| 原始路径         | 转换后路径 |
|------------------|------------|
| `/root`          | `/`        |
| `/notFound`      | `/*`       |
| `/users/[id]`    | `/users/:id` |

### 🔁 嵌套路由自动构建

支持通过路径命名约定自动构建嵌套路由，无论是动态参数路径还是静态路径：

- `/users` 为父路由
- `/users/profile` 或 `/users/:id` 会自动成为其子路由

``tsx
{
  path: '/users',
  Component: () => <Users />,
},
{
  path: '/users/profile',
  Component: () => <Profile />,
}
```

会被自动构建成：

``tsx
{
  path: '/users',
  Component: () => <Users />,
  children: [
    {
      path: 'profile',
      Component: () => <Profile />,
    }
  ]
}
```

### 📝 核心 API

#### `buildRouteTree(routes: MyRouteObject[])`

构建具有父子层级结构的路由树，支持静态路径和动态参数路径的统一处理。

#### `formatRoutes(routes: (MyRouteObject & { isRoot?: boolean })[])`

统一格式化路由数组，防止重复路径，并处理根路由。

#### `handleRootRoute(routes: (MyRouteObject & { isRoot?: boolean })[])`

确保只存在一个根路由（`isRoot: true`），并将其作为主路由包裹其他路由。

### 💡 使用方法

#### 1. 在 `main.tsx` 中使用

``tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterAutoProvider } from './router';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterAutoProvider />
  </React.StrictMode>
);
```

#### 2. 添加新页面

只需在 `src/pages/` 下创建新目录，并添加 `index.tsx` 和可选的 `page.ts` 文件即可自动注册路由。

### ⚠️ 注意事项

- **路径冲突检测**：如果多个路由配置了相同的 `path`，将抛出错误。
- **根路由限制**：最多只能有一个路由设置 `isRoot: true`。
- **懒加载支持**：默认支持懒加载，可通过 `loading` 属性自定义加载状态组件。
- **路径参数**：支持使用 `[param]` 语法，会自动转换为 `:param`。

### 🧪 开发调试

可以通过打印 `routes` 查看当前路由配置：

```tsx
import { routes } from '@/router';

console.log(routes);
```

这将帮助你验证路由结构是否符合预期。

# `react-auto-router`

> 基于 React + TypeScript + React Router v7 的约定式路由库，支持自动扫描页面目录并生成嵌套路由配置。

[![npm version](https://img.shields.io/npm/v/react-auto-router)](https://www.npmjs.com/package/react-auto-router)
[![License](https://img.shields.io/npm/l/react-auto-router)](LICENSE)

`react-auto-router` 是一个轻量级、可扩展的约定式路由库，基于 `react-router` 和 `vite` 构建，支持自动扫描页面组件并生成嵌套路由配置，开箱即用。

## 📦 安装

```bash
npm install react-auto-router
```

## 🚀 快速开始

### 1. 页面目录结构要求

你的项目需遵循以下目录结构来启用自动路由发现功能：

```bash
src/
└── pages/
    ├── index.tsx            # 首页 `/`
    ├── about/
    │   └── index.tsx        # `/about`
    └── user/
        ├── index.tsx        # `/user`
        └── [id]/              # 动态路径 `/user/:id`
            └── index.tsx
```

### 2. 创建路由配置

在你的入口文件中（如 `main.tsx`）创建并挂载路由：

```tsx
import { RouterAutoProvider } from 'react-auto-router';
import React from 'react';
import ReactDOM from 'react-dom/client';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterAutoProvider />
  </React.StrictMode>
);
```

### 3. 页面配置（可选）

你可以在每个页面目录中添加 `page.ts` 文件来自定义路由行为：

```ts
// src/pages/user/[id]/page.ts
import { PageConfigObject } from 'react-auto-router';

export default {
  loader: async ({ params }) => {
    // 页面加载前数据预取
    return { id: params.id };
  },
  loading: () => <div>Loading...</div>, // 可选：自定义加载组件
} as PageConfigObject;
```

## 🔁 支持的路由特性

- 基于 `react-router` v7 构建，支持最新 API 和特性
- 自动识别嵌套路由（如 `/user/id` 或 `/user/:id`）
- 支持动态参数路径 `[id]` → `:id`
- 懒加载支持，可通过 `loading` 属性自定义加载状态
- 防止重复路径定义
- 根路由处理（最多一个）

## 🛠️ API 文档

### `<RouterAutoProvider />`

自动构建并挂载路由实例，无需手动编写路由表。

### `buildRouteTree(routes)`

用于手动构建路由树的函数，适用于需要自定义路由逻辑的场景。

## 🧪 开发调试

你可以通过如下方式查看当前生成的路由结构：

```ts
import { routes } from 'react-auto-router';
console.log(routes);
```

## ⚠️ 注意事项

- 确保页面目录结构符合约定，否则路由无法正确生成。
- 不要手动修改生成的路由对象，除非你知道自己在做什么。
- 使用动态参数时，请确保路径格式为 `[param]`，例如 `/user/[id]`。

## 📁 目录结构示例

```
src/
└── pages/
    ├── about/
    │   ├── index.tsx
    │   └── page.ts
    └── user/
        ├── index.tsx
        └── [id]/
            └── index.tsx
```

## 💡 贡献指南

欢迎贡献代码或提出问题！请参考 [CONTRIBUTING.md](CONTRIBUTING.md) 获取更多信息。

## 📝 许可证

MIT License
