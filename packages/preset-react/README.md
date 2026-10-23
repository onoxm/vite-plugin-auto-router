# @onoxm/auto-router-preset-react

Typed route augmentation for [`@onoxm/vite-plugin-auto-router`](../plugin/README.md) on React.

English | [中文](./README.zh-CN.md)

## ✨ Features

- Exports `preset`, passed directly to the plugin's `preset` option
- Generates `<typesDir>/onoxm-auto-router.d.ts` (next to `vite-env.d.ts`) with a `RouteRegistry` module augmentation:
  - `paths`: union of every navigable path; dynamic segments become template literal types (`` `/order/${string}` ``)
  - `patterns`: path pattern → param name → param type
  - `names`: union of route names
- **Type-only**: no runtime code, no runtime dependencies
- Runs only when route metadata changes — editing page contents does not rewrite the file

## 🚀 Installation

```bash
npm install -D @onoxm/auto-router-preset-react
```

Requires `@onoxm/vite-plugin-auto-router@>=0.12.0`.

## 🔧 Usage

```ts
import { preset } from '@onoxm/auto-router-preset-react'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'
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

- `react-router` is an optional peer dependency — install it only if your app imports it
- `injectTypes: false` only stops the plugin from editing `vite-env.d.ts`; the generated file is still written
- `RouteRegistry` falls back to a wide type until the file exists, so consumers never fail to compile — they just lose completions
