# @onoxm/auto-router-preset-vue

Typed route augmentation for [`@onoxm/vite-plugin-auto-router`](../plugin/README.md) on Vue.

English | [中文](./README.zh-CN.md)

## ✨ Features

- Exports `preset`, passed directly to the plugin's `preset` option
- Generates `<typesDir>/onoxm-auto-router.d.ts` (next to `vite-env.d.ts`) with a `vue-router` module augmentation — `TypesConfig.RouteNamedMap`:
  - One `RouteRecordInfo<Name, Path, ParamRaw, ParamNormalized>` per named route
  - Enables typed paths and params in `RouterLink`, `useRoute`, `useRouter` and friends
  - Route syntax `[id]` is converted back to vue-router's `:id`; routes without params use `Record<never, never>`
- **Type-only**: no runtime code, no runtime dependencies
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

## 📄 Generated file

- Written to the directory containing `vite-env.d.ts` (usually `src/`), so `tsconfig.include` already covers it and no `/// <reference path>` is needed
- Falls back to the project root when no env file exists
- Content is identical to the previous run when metadata is unchanged, so TypeScript / Vite are not re-triggered on save
- Commit it, or add it to `.gitignore` if you regenerate it before every type check

## 📝 Notes

- Typed routes require `vue-router@>=4.4.0`; older versions still build, but the augmentation is ignored
- `vue-router` is an optional peer dependency — install it only if your app imports it
- `injectTypes: false` only stops the plugin from editing `vite-env.d.ts`; the generated file is still written
