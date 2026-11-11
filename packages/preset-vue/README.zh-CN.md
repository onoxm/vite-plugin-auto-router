# @onoxm/auto-router-preset-vue

为 [`@onoxm/vite-plugin-auto-router`](../plugin/README.zh-CN.md) 的 Vue 项目提供路由类型增强：生成 `vue-router` 的类型化路由表，让 `RouterLink`、`useRoute` 与增强包的 `Link`、`useNavigate`、`useParams` 在模板和脚本里都能获得路径与参数补全。

[English](./README.md) | 中文

📖 **完整文档：https://onoxm.github.io/vite-plugin-auto-router/guide/typed-navigation**

## ✨ 提供什么

- 生成 `<typesDir>/onoxm-auto-router.d.ts`（默认与 `vite-env.d.ts` 同目录）：
  - 增强 `vue-router` 的 `TypesConfig.RouteNamedMap`，每条命名路由生成一个 `RouteRecordInfo`，`RouterLink` / `useRoute` / `useRouter` 自动获得补全
  - 增强本包的 `RouteRegistry`，供 `/navigation` 子路径使用
  - 对外路径语法 `[id]` 在生成件中转回 vue-router 的 `:id`
- 运行时子路径 `@onoxm/auto-router-preset-vue/navigation`：`Link`、`useNavigate`、`useParams`、`resolveTarget`
- `Link` 是 `RouterLink` 的**薄壳**：除 `to` 外所有 props、`v-slot` / `custom` 插槽、`replace` / `state` 等原样透传，类型完整继承
- 仅在路由元信息变化时重写生成件，修改页面内容不会触发

## 🚀 安装

```bash
npm install -D @onoxm/auto-router-preset-vue
```

需要 `@onoxm/vite-plugin-auto-router@>=0.12.0` 与 `vue-router@>=4.4.0`（类型化路由从 4.4 开始支持）。

## 🔧 注册

```ts
import { preset } from '@onoxm/auto-router-preset-vue'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [onoAutoRouter({ preset })]
})
```

可以与其他 preset 并列，例如内置的日志预览：`onoAutoRouter({ preset: [preset, log.tree] })`。

> `preset` **本身就是函数**，直接传引用；写成 `preset()` 会被跳过。

## 🧭 使用

```vue
<script setup lang="ts">
  import { Link, useNavigate } from '@onoxm/auto-router-preset-vue/navigation'

  const navigate = useNavigate()
</script>

<template>
  <!-- 字符串形态与原生 RouterLink 完全一致 -->
  <Link to="/about">about</Link>

  <!-- 项目自己的 [id] 模式：params 由生成件推导并校验 -->
  <Link :to="{ path: '/user/[userId]', params: { userId: '42' } }">user</Link>

  <!-- 原生 name 写法原样透传 -->
  <Link :to="{ name: 'userDetail', params: { userId: '42' } }">user</Link>

  <button @click="navigate('/pricing')">pricing</button>
</template>
```

参数收窄：

```ts
// 不传泛型时返回原生 RouteParamsGeneric
const { userId } = useParams<'/user/[userId]'>()
```

`useParams` 取的是**路径模式**（与 `patterns` 同一套键，`[id]` 语法）；`useRoute('/user/[userId]')` 取的是路由**名**，二者都会收窄参数。声明 `RouteNamedMap` 后，不带参数的 `useRoute()` 会退化为全部路由的并集。

## 📄 生成文件

- 写在 `vite-env.d.ts` 所在目录（通常是 `src/`），该目录已在 `tsconfig.include` 内，无需 `/// <reference path>`；无 env 文件时回退到项目根目录
- 生成件未被产出时 `RouteRegistry` 退化为宽类型，消费方不会编译失败，只是暂时没有补全
- 建议加入格式化工具的忽略列表，并纳入版本控制
- `injectTypes: false` 只关闭对 `vite-env.d.ts` 的改写，生成件本身仍会写入

## 📚 相关文档

| 内容          | 链接                                                                   |
| ------------- | ---------------------------------------------------------------------- |
| 类型安全导航  | https://onoxm.github.io/vite-plugin-auto-router/guide/typed-navigation |
| `preset` 选项 | https://onoxm.github.io/vite-plugin-auto-router/reference/preset       |
| 类型目录配置  | https://onoxm.github.io/vite-plugin-auto-router/reference/options      |
| 更新日志      | https://onoxm.github.io/vite-plugin-auto-router/changelog              |
| 主包 README   | https://www.npmjs.com/package/@onoxm/vite-plugin-auto-router           |

## 📄 License

MIT
