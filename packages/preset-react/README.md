# @onoxm/auto-router-preset-react

Typed route augmentation for [`@onoxm/vite-plugin-auto-router`](../plugin/README.md) on React: the generated route metadata is compiled into types, so paths and params of `Link`, `useNavigate` and `useParams` are checked at build time.

English | [中文](./README.zh-CN.md)

📖 **Full documentation: https://onoxm.github.io/vite-plugin-auto-router/en/guide/typed-navigation**

## ✨ What you get

- Generates `<typesDir>/onoxm-auto-router.d.ts` (next to `vite-env.d.ts` by default):
  - `paths`: union of navigable paths, with dynamic segments as template literal types (e.g. `` `/order/${string}` ``)
  - `patterns`: path pattern → param name → param type
  - `names`: union of route names
- Runtime entry `@onoxm/auto-router-preset-react/navigation`: `Link`, `Navigate`, `useNavigate`, `useParams`, `resolveTarget`
- `Link` is built on the native `NavLink`: `end`, `caseSensitive`, `className` / `style` functions, render-prop `children`, and the `active` / `aria-current` behavior are all preserved
- The generated file is rewritten only when route metadata changes — editing page contents does not trigger it

## 🚀 Installation

```bash
npm install -D @onoxm/auto-router-preset-react
```

Requires `@onoxm/vite-plugin-auto-router@>=0.12.0`.

## 🔧 Register

```ts
import { preset } from '@onoxm/auto-router-preset-react'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [onoAutoRouter({ preset })]
})
```

It can sit alongside other presets, e.g. the built-in log preview: `onoAutoRouter({ preset: [preset, log.tree] })`.

> `preset` **is the function itself** — pass the reference; calling `preset()` makes the runner skip it.

## 🧭 Usage

```tsx
import { Link, useNavigate } from '@onoxm/auto-router-preset-react/navigation'

export const Nav = () => {
  const navigate = useNavigate()
  return (
    <>
      {/* String form: static paths are completed; external and runtime URLs are not checked */}
      <Link to="/about" />

      {/* Path object: param keys and types are derived from the pattern */}
      <Link to={{ path: '/order/detail/[id]', params: { id: '42' } }} />

      {/* Named form: renaming a path does not affect it once a name is configured */}
      <button
        onClick={() => navigate({ name: 'orderDetail', params: { id } })}
      />
    </>
  )
}
```

Narrowing params:

```tsx
// Without a type argument it is exactly the native useParams()
const { id } = useParams<'/lib/[id]'>()
```

The pattern must be passed explicitly, and keys use `[id]` syntax — the same as the generated `patterns`, not `:id`.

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
