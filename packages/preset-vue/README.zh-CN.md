# @onoxm/auto-router-preset-vue

为 [`@onoxm/vite-plugin-auto-router`](../plugin/README.zh-CN.md) 的 Vue 项目提供路由类型增强。

[English](./README.md) | 中文

## ✨ 功能

- 导出 `preset`，直接传给主插件的 `preset` 配置项（包根入口 Node 安全）
- 生成 `<typesDir>/onoxm-auto-router.d.ts`（与 `vite-env.d.ts` 同目录）：
  - 通过 `vue-router` 的模块增强填充 `TypesConfig.RouteNamedMap`：每条命名路由生成一个 `RouteRecordInfo<Name, Path, ParamRaw, ParamNormalized>`，自动启用 `RouterLink`、`useRoute`、`useRouter` 等入口的路径与参数补全
  - 同时增强本包的 `RouteRegistry`，供 `/navigation` 子路径的类型安全导航使用
  - 对外路径语法 `[id]` 在生成件中转回 vue-router 的 `:id`；无参数路由使用 `Record<never, never>`
- 运行时子路径 `@onoxm/auto-router-preset-vue/navigation`：类型安全的 `Link` / `useNavigate`
  - `Link` 是 `RouterLink` 的**薄壳**：除 `to` 外所有 props、`v-slot` / `custom` 插槽、`replace` / `state` 等全部原样透传。类型上也完整继承 `RouterLink` 的 props 与槽位（`active-class`、`exact-active-class`、`aria-current-value`、`isActive`、`isExactActive` 等），模板里的补全与校验和原生一致
  - `to` 额外支持项目自己的 `[id]` 路径模式 + `params`；原生字符串与 `{ path }` / `{ name }` 写法保持原样
- **仅在路由元信息变化时生成**：修改页面组件内容不会重写文件

## 🚀 安装

```bash
npm install -D @onoxm/auto-router-preset-vue
```

需要 `@onoxm/vite-plugin-auto-router@>=0.12.0` 与 `vue-router@>=4.4.0`（类型化路由）。

## 🔧 使用

```ts
import { preset } from '@onoxm/auto-router-preset-vue'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [onoAutoRouter({ preset })]
})
```

也可以与其他 preset 并列，例如内置的日志预览：

```ts
import { log } from '@onoxm/vite-plugin-auto-router/log'

export default defineConfig({
  plugins: [onoAutoRouter({ preset: [preset, log.tree] })]
})
```

不要把它当工厂函数调用 —— `preset` **本身就是**那个函数。

### 类型安全导航

```vue
<script setup lang="ts">
  import { Link, useNavigate } from '@onoxm/auto-router-preset-vue/navigation'

  const navigate = useNavigate()
</script>

<template>
  <!-- 字符串形态：与原生 RouterLink 完全一致 -->
  <Link to="/about">about</Link>

  <!-- 项目自己的 [id] 模式：params 的键由生成件推导，传错键名直接报错 -->
  <Link :to="{ path: '/user/[userId]', params: { userId: '42' } }">user</Link>

  <!-- 原生 name 写法原样透传；派生名会被换算成具体路径 -->
  <Link :to="{ name: 'userDetail', params: { userId: '42' } }">user</Link>

  <button @click="navigate('/pricing')">pricing</button>
</template>
```

与 React 侧的区别是刻意的：vue-router 原生就支持 `{ name, params }`，所以这里不做额外编译；只有**派生名**（默认等于路径、运行时并不存在该 name）需要借助主包的 `virtual:onoxm-auto-router/meta` 换算成具体路径。显式配置的 `name` 与路径模式不相等，直接交给原生解析。

字符串形态的路径补全由 vue-router 自己的类型化路由提供（候选来自生成件的 `RouteNamedMap`，动态段是 `:id` 写法）；项目自己的 `[id]` 写法只存在于对象形态，因为字符串里没有 `params` 可填，列出来只会引导出无法匹配的字面量。

`string` 保持原样透传（外部链接、运行时拼出来的地址都不受校验）。`{ name }` 会收窄到生成件里的 `RouteNamedMap`，`params` 的键同样受校验。`{ path }` 与原生 vue-router 一样宽松 —— `RouteLocationAsPathTyped` 接受任意字符串，普通路径写错只会在运行时暴露；`[id]` 模式形态会补全路径并校验 `params` 键名，但**漏传**不会被类型层拦住（vue-router 本身就把 `params` 视为可选，运行时由 resolver 抛错）。所有形式最终都还是 `RouteLocationRaw`，`query` / `hash` / `replace` / `state` 一并保留。

## 📄 生成文件

- 写在 `vite-env.d.ts` 所在目录（通常是 `src/`），该目录本就在 `tsconfig.include` 内，因此不需要 `/// <reference path>`
- 没有 env 文件时回退到项目根目录
- 元信息未变化时内容与上一轮一致，不会触发 TypeScript / Vite 重新处理
- 建议加入格式化工具的忽略列表（如 `.prettierignore`）—— 它是生成件，格式化后每次构建都会产生新的 diff
- 建议纳入版本控制；若每次类型检查前都会重新生成，也可以加入 `.gitignore`

## 📝 说明

- 类型化路由要求 `vue-router@>=4.4.0`；更低版本仍能构建，但模块增强会被忽略
- 声明了 `RouteNamedMap` 之后，不带参数的 `useRoute()` 得到的是**全部路由的并集**，`route.params` 需要收窄 —— 改为传入路由名：`useRoute('/user/[id]')`
- `vue-router` 是可选 peer 依赖 —— 只有应用真的 import 它时才需要安装
- `injectTypes: false` 只关闭插件对 `vite-env.d.ts` 的改写，生成件本身仍会写入
