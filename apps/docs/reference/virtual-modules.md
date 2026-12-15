# 虚拟模块与类型注入

## 虚拟模块

路由代码**始终**通过 Vite 虚拟模块 `virtual:onoxm-auto-router/react`（或 `/vue`）在内存中提供，**不会写入磁盘**。磁盘上只可能出现 `preset` 产出的文件（如增强包的类型生成件）。

```ts
// src/router/index.ts
import { createBrowserRouter } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

export const router = createBrowserRouter(routes)
```

页面配置文件同样从虚拟模块导入 `defineConfig`：

```ts
// src/pages/user/index.config.ts
import { defineConfig } from 'virtual:onoxm-auto-router/react'

export default defineConfig({
  type: 'single'
})
```

`RouteConfig` 是页面内联配置 / 独立配置模块使用的**类型导出**，通过 `import type` 引入，不会进入运行时产物：

```ts
import type { RouteConfig } from 'virtual:onoxm-auto-router/react'

export const routeConfig: RouteConfig = {
  path: '/about'
}
```

## 首次使用必读

插件会在 Vite 启动后的 `configResolved` 钩子中，把下面这一行注入 `vite-env.d.ts`：

```ts
/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />
```

如果构建脚本先跑 `tsc` 再跑 `vite build`（如 `tsc -b && vite build`），**第一次**构建可能会因为 `tsc` 无法解析 `virtual:onoxm-auto-router/*` 而失败。

**解决方法**：先单独运行一次 `vite dev` 或 `vite build`，插件会自动更新 `vite-env.d.ts`，之后将该文件提交到版本控制，后续构建都能正常通过。

## 类型注入规则

注入是插件的基础能力，**不依赖任何生成文件**：未配置 `preset` 的项目只会多出这一行，不会产生额外文件。

| 场景                                      | 行为                                          |
| ----------------------------------------- | --------------------------------------------- |
| 配置了 `typesDir`                         | 使用 `<typesDir>/vite-env.d.ts`，不存在则创建 |
| `pagesDir` 向上找到 `vite-env.d.ts`       | 写入最近的那一份                              |
| 该文件已含 types 引用且位于文件头         | 跳过，内容不变（幂等）                        |
| 该文件已有引用但在语句之后                | 挪到文件头（三斜线指令必须早于任何语句）      |
| 该文件存在但缺 types 引用                 | 插到文件头                                    |
| 根目录 `vite-env.d.ts` 存在但 `src/` 下无 | 写入根目录文件                                |
| 都不存在、有 `src/` 目录                  | 创建 `src/vite-env.d.ts` 并写入               |
| 都不存在、无 `src/` 目录                  | 创建根目录 `vite-env.d.ts` 并写入             |
| 任何注入异常                              | 仅 warn，不抛错，不阻塞 Vite 启动             |

::: warning 注入会改写受版本控制的文件
若不想让插件动你的源码树，设置 `injectTypes: false`（此时需要自行声明虚拟模块类型）。
:::

## 增强包生成件

配置了增强包（`@onoxm/auto-router-preset-react` / `-vue`）时，它们会把类型增强写到**类型目录**下的 `onoxm-auto-router.d.ts`（Vite 模板下即 `src/onoxm-auto-router.d.ts`）。

- 该目录本来就在 `tsconfig.include` 范围内，因此**不需要**再追加 `/// <reference path>`，引用关系只有一层；
- 文件名带 `onoxm-` 前缀，避免覆盖你自己写的同名文件；
- 生成件由增强包随路由元信息变化重写，建议加入格式化工具忽略列表。

## 构建与 SSR 兼容性

虚拟模块同时支持 `vite dev` 与 `vite build`（含 SSR 构建），在构建阶段与普通源文件一样被解析处理。生成的路由代码是纯数据（不依赖浏览器 API），因此兼容服务端渲染环境。

插件不提供 SSR 专用入口：React SSR 场景下，需要在 server entry 中使用 `createStaticRouter` 而非 `createBrowserRouter`。
