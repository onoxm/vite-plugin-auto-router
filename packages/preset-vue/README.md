# @onoxm/auto-router-preset-vue

Typed route augmentation for [`@onoxm/vite-plugin-auto-router`](../plugin/README.md) on Vue: it generates the typed route table for `vue-router`, so `RouterLink`, `useRoute` and the package's own `Link`, `useNavigate`, `useParams` get path and param completion in both templates and scripts.

English | [中文](./README.zh-CN.md)

📖 **Full documentation: https://onoxm.github.io/vite-plugin-auto-router/en/guide/typed-navigation**

## ✨ What you get

- Generates `<typesDir>/onoxm-auto-router.d.ts` (next to `vite-env.d.ts` by default):
  - Augments `vue-router`'s `TypesConfig.RouteNamedMap` with one `RouteRecordInfo` per named route, enabling typed `RouterLink` / `useRoute` / `useRouter`
  - Augments this package's `RouteRegistry` for the `/navigation` entry
  - The public `[id]` path syntax is converted back to vue-router's `:id`
- Runtime entry `@onoxm/auto-router-preset-vue/navigation`: `Link`, `useNavigate`, `useParams`, `resolveTarget`
- `Link` is a **thin wrapper** over `RouterLink`: every prop except `to`, plus `v-slot` / `custom` slots and `replace` / `state`, is forwarded untouched with the full native types
- The generated file is rewritten only when route metadata changes — editing page contents does not trigger it

## 🚀 Installation

```bash
npm install -D @onoxm/auto-router-preset-vue
```

Requires `@onoxm/vite-plugin-auto-router@>=0.12.0` and `vue-router@>=4.4.0` (typed routes landed in 4.4).

## 🔧 Register

```ts
import { preset } from '@onoxm/auto-router-preset-vue'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [onoAutoRouter({ preset })]
})
```

It can sit alongside other presets, e.g. the built-in log preview: `onoAutoRouter({ preset: [preset, log.tree] })`.

> `preset` **is the function itself** — pass the reference; calling `preset()` makes the runner skip it.

## 🧭 Usage

```vue
<script setup lang="ts">
  import { Link, useNavigate } from '@onoxm/auto-router-preset-vue/navigation'

  const navigate = useNavigate()
</script>

<template>
  <!-- String form behaves exactly like native RouterLink -->
  <Link to="/about">about</Link>

  <!-- The project's own [id] pattern: params are derived and checked -->
  <Link :to="{ path: '/user/[userId]', params: { userId: '42' } }">user</Link>

  <!-- Native name form is forwarded untouched -->
  <Link :to="{ name: 'userDetail', params: { userId: '42' } }">user</Link>

  <button @click="navigate('/pricing')">pricing</button>
</template>
```

Narrowing params:

```ts
// Without a type argument it returns the native RouteParamsGeneric
const { userId } = useParams<'/user/[userId]'>()
```

`useParams` narrows by **path pattern** (the same `patterns` keys, `[id]` syntax), while `useRoute('/user/[userId]')` narrows by route **name**. Once `RouteNamedMap` is declared, calling `useRoute()` without an argument degrades to the union of all routes.

## 📄 Generated file

- Written next to `vite-env.d.ts` (usually `src/`), which `tsconfig.include` already covers — no `/// <reference path>` needed; falls back to the project root when no env file exists
- Before the file exists, `RouteRegistry` degrades to a wide type, so consumers still compile, just without completion
- Add it to your formatter's ignore list and keep it under version control
- `injectTypes: false` only stops the `vite-env.d.ts` rewrite; the generated file is still written

## 📚 Documentation

| Topic            | Link                                                                      |
| ---------------- | ------------------------------------------------------------------------- |
| Typed navigation | https://onoxm.github.io/vite-plugin-auto-router/en/guide/typed-navigation |
| `preset` option  | https://onoxm.github.io/vite-plugin-auto-router/en/reference/preset       |
| Types directory  | https://onoxm.github.io/vite-plugin-auto-router/en/reference/options      |
| Changelog        | https://onoxm.github.io/vite-plugin-auto-router/en/changelog              |
| Main package     | https://www.npmjs.com/package/@onoxm/vite-plugin-auto-router              |

## 📄 License

MIT
