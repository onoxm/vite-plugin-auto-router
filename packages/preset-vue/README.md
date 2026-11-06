# @onoxm/auto-router-preset-vue

Typed route augmentation for [`@onoxm/vite-plugin-auto-router`](../plugin/README.md) on Vue.

English | [中文](./README.zh-CN.md)

## ✨ Features

- Exports `preset`, passed directly to the plugin's `preset` option (Node-safe root entry)
- Generates `<typesDir>/onoxm-auto-router.d.ts` (next to `vite-env.d.ts`):
  - A `vue-router` module augmentation — `TypesConfig.RouteNamedMap` — with one `RouteRecordInfo<Name, Path, ParamRaw, ParamNormalized>` per named route, enabling typed paths and params in `RouterLink`, `useRoute`, `useRouter` and friends
  - A `RouteRegistry` augmentation consumed by the `/navigation` runtime entry
  - Route syntax `[id]` is converted back to vue-router's `:id`; routes without params use `Record<never, never>`
- Runtime entry `@onoxm/auto-router-preset-vue/navigation`: typed `Link` / `useNavigate`
  - `Link` is a **thin wrapper** over `RouterLink`: every prop except `to`, plus `v-slot` / `custom` slots, `replace` / `state`, etc., is forwarded untouched. Its props and slot types mirror `RouterLink` (`active-class`, `exact-active-class`, `aria-current-value`, `isActive`, `isExactActive`, ...), so templates get the same completion and checks
  - `to` additionally accepts the project's own `[id]` path pattern + `params`; native strings and `{ path }` / `{ name }` keep working as before
- Runs only when route metadata changes — editing page contents does not rewrite the file

## 🚀 Installation

```bash
npm install -D @onoxm/auto-router-preset-vue
```

Requires `@onoxm/vite-plugin-auto-router@>=0.12.0` and `vue-router@>=4.4.0` (typed routes).

## 🔧 Usage

```ts
import { preset } from '@onoxm/auto-router-preset-vue'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [onoAutoRouter({ preset })]
})
```

Pass it alone (`preset: preset` is shorthand for naming the import `preset`) or combine it with other presets, e.g. the built-in log preview:

```ts
import { log } from '@onoxm/vite-plugin-auto-router/log'

export default defineConfig({
  plugins: [onoAutoRouter({ preset: [preset, log.tree] })]
})
```

Do not call it as a function — `preset` **is** the function.

### Typed navigation

```vue
<script setup lang="ts">
  import { Link, useNavigate } from '@onoxm/auto-router-preset-vue/navigation'

  const navigate = useNavigate()
</script>

<template>
  <!-- string form: identical to native RouterLink -->
  <Link to="/about">about</Link>

  <!-- project pattern: params keys come from the generated types -->
  <Link :to="{ path: '/user/[userId]', params: { userId: '42' } }">user</Link>

  <!-- native name form passes through; derived names resolve to a concrete path -->
  <Link :to="{ name: 'userDetail', params: { userId: '42' } }">user</Link>

  <button @click="navigate('/pricing')">pricing</button>
</template>
```

The difference from the React preset is deliberate: vue-router already understands `{ name, params }`, so nothing is compiled here. Only **derived names** (default = the path, with no real `name` field at runtime) are resolved through the plugin's `virtual:onoxm-auto-router/meta`; explicit names differ from their path pattern and are handed to vue-router as-is.

String-path completions come from vue-router's own typed routes (candidates built from the generated `RouteNamedMap`, with `:id` for dynamic segments). The project's `[id]` syntax only exists in the object form, since a string has no `params` to fill — listing it would only lead to literal paths that cannot match.

`string` passes through untouched (external links, runtime-built URLs). `{ name }` is narrowed to the names in the generated `RouteNamedMap`, and `params` keys are checked. `{ path }` stays exactly as loose as native vue-router — `RouteLocationAsPathTyped` accepts any string, so a typo in a plain path only surfaces at runtime; the `[id]` pattern form adds autocompletion and `params` key checking, but a missing key is not caught by the type checker because vue-router itself treats `params` as optional (the runtime resolver throws instead). Every form still ends up as a `RouteLocationRaw` — `query` / `hash` / `replace` / `state` are preserved.

## 📄 Generated file

- Written to the directory containing `vite-env.d.ts` (usually `src/`), so `tsconfig.include` already covers it and no `/// <reference path>` is needed
- Falls back to the project root when no env file exists
- Content is identical to the previous run when metadata is unchanged, so TypeScript / Vite are not re-triggered on save
- Add it to your formatter's ignore list (e.g. `.prettierignore`) — it is generated output, and formatting it would produce a diff on every build
- Commit it, or add it to `.gitignore` if you regenerate it before every type check

## 📝 Notes

- Typed routes require `vue-router@>=4.4.0`; older versions still build, but the augmentation is ignored
- Once `RouteNamedMap` is declared, `useRoute()` without arguments returns the **union of every route**, so `route.params` needs narrowing — pass the route name instead: `useRoute('/user/[id]')`
- `vue-router` is an optional peer dependency — install it only if your app imports it
- `injectTypes: false` only stops the plugin from editing `vite-env.d.ts`; the generated file is still written
