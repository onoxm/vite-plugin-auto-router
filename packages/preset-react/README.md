# @onoxm/auto-router-preset-react

Typed route augmentation for [`@onoxm/vite-plugin-auto-router`](../plugin/README.md) on React.

English | [中文](./README.zh-CN.md)

## ✨ Features

- Exports `preset`, passed directly to the plugin's `preset` option (Node-safe root entry)
- Generates `<typesDir>/onoxm-auto-router.d.ts` (next to `vite-env.d.ts`) with a `RouteRegistry` module augmentation:
  - `paths`: union of every navigable path; dynamic segments become template literal types (`` `/order/${string}` ``)
  - `patterns`: path pattern → param name → param type
  - `names`: union of route names
- Runtime entry `@onoxm/auto-router-preset-react/navigation`: typed `Link` / `Navigate` / `useNavigate`
  - `to` accepts a plain string, `{ path, params }`, `{ name, params }`, or the native `{ pathname, search, hash }`
  - Param keys come from the generated types; dynamic segments are resolved at runtime through the plugin's `virtual:onoxm-auto-router/meta`
  - `Link` is built on the native `NavLink`: `end`, `caseSensitive`, `className` / `style` functions, render-prop `children`, and the `active` / `aria-current` behavior are all kept — no separate `NavLink` export
  - `Navigate` performs declarative redirects; `replace` / `state` / `relative` are forwarded untouched
- Runs the preset only when route metadata changes — editing page contents does not rewrite the file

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

### Typed navigation

```tsx
import { Link, useNavigate } from '@onoxm/auto-router-preset-react/navigation'

export const Nav = () => {
  const navigate = useNavigate()
  return (
    <>
      {/* string form: completions + template-literal dynamic segments */}
      <Link to="/order/detail/42" />

      {/* path form: params keys and types are derived from the pattern */}
      <Link to={{ path: '/order/detail/[id]', params: { id: '42' } }} />

      {/* active form: identical to the native NavLink */}
      <Link
        to="/order/detail/42"
        end
        className={({ isActive }) => (isActive ? 'active' : '')}
      />

      {/* name form: survives path refactors when `name` is set in config */}
      <button
        onClick={() => navigate({ name: 'orderDetail', params: { id } })}
      />
    </>
  )
}
```

Declarative redirects accept the same forms:

```tsx
import { Navigate } from '@onoxm/auto-router-preset-react/navigation'
;<Navigate to={{ path: '/order/detail/[id]', params: { id: '42' } }} replace />
```

The string form offers **completions for static paths** (derived from the generated `patterns`, e.g. `/`, `/about`, `/lib`) while still accepting any string, so external links (`https://…`) and runtime-built URLs keep working. Dynamic routes (`[id]`) are intentionally absent from the string completions — use the `{ path, params }` or `{ name, params }` form for those. The `{ path }` form only accepts **known patterns** (the same list as `paths`); for a URL you assemble at runtime use the plain string or `{ pathname, search, hash }` form.

The preset must be registered for the runtime entry to work: the route metadata it relies on is the same metadata the preset receives.

## 📄 Generated file

- Written to the directory containing `vite-env.d.ts` (usually `src/`), so `tsconfig.include` already covers it and no `/// <reference path>` is needed
- Falls back to the project root when no env file exists
- Content is identical to the previous run when metadata is unchanged, so TypeScript / Vite are not re-triggered on save
- Add it to your formatter's ignore list (e.g. `.prettierignore`) — it is generated output, and formatting it would produce a diff on every build
- Commit it, or add it to `.gitignore` if you regenerate it before every type check

## 📝 Notes

- The root entry has no runtime dependency; `./navigation` requires `react` and `react-router` (the latter is an optional peer — install it only if your app imports it)
- `injectTypes: false` only stops the plugin from editing `vite-env.d.ts`; the generated file is still written
- `RouteRegistry` falls back to a wide type until the file exists, so consumers never fail to compile — they just lose completions
- Navigation by an explicit `name` in `{ name }` form falls back to a wide `params` type: explicit names are unrelated to path patterns, so param keys cannot be derived
