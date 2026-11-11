# Typed Navigation

Typed routes are enabled on demand through two **independent enhancement packages**. Each package exports a `preset` to pass to the main plugin and provides a runtime navigation entry:

| Package                           | Type augmentation                                            | Runtime entry  |
| --------------------------------- | ------------------------------------------------------------ | -------------- |
| `@onoxm/auto-router-preset-react` | `RouteRegistry` used by `Link` / `Navigate` / `useNavigate`  | `./navigation` |
| `@onoxm/auto-router-preset-vue`   | `vue-router`'s `TypesConfig.RouteNamedMap` + `RouteRegistry` | `./navigation` |

Routes work fine without the enhancement packages; you simply lose path and param completions while navigating.

## Install and register

::: code-group

```bash [React]
npm install -D @onoxm/auto-router-preset-react
```

```bash [Vue]
npm install -D @onoxm/auto-router-preset-vue
```

:::

```ts
// vite.config.ts
import { preset } from '@onoxm/auto-router-preset-react'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [onoAutoRouter({ preset })]
})
```

It can also sit alongside other presets:

```ts
import { log } from '@onoxm/vite-plugin-auto-router/log'

export default defineConfig({
  plugins: [onoAutoRouter({ preset: [preset, log.tree] })]
})
```

::: warning preset is a function, not a factory
Pass `preset` directly; do not write `preset()` — `preset` **is** that function, and calling it as a factory makes the runner silently skip it.
:::

## Generated file

- Written to the directory containing `vite-env.d.ts` (usually `src/`), which `tsconfig.include` already covers, so no `/// <reference path>` is needed;
- Falls back to the project root when no env file exists (`typesDir` can be set explicitly; see [Plugin Options](/en/reference/options));
- **Generated only when route metadata changes**: editing page component contents does not rewrite the file;
- Add it to your formatter's ignore list (e.g. `.prettierignore`) — it is generated output, and formatting it produces a new diff on every build;
- Commit it to version control; if it is regenerated before every type check, adding it to `.gitignore` is fine too.

::: tip What happens without a preset
If the enhancement package is declared in `package.json` but `preset` is not passed, the plugin prints a one-line notice during `configResolved`. The runtime entry still works; only the types fall back to wide types.
:::

## React side

### The three forms

```tsx
import {
  Link,
  Navigate,
  useNavigate
} from '@onoxm/auto-router-preset-react/navigation'

export const Nav = () => {
  const navigate = useNavigate()
  return (
    <>
      {/* ① String form: static paths get completions */}
      <Link to="/order/list" />

      {/* ② Path-object form: params keys and types are derived from the pattern */}
      <Link to={{ path: '/order/detail/[id]', params: { id: '42' } }} />

      {/* ③ Named form: with an explicit name, path renames do not affect this */}
      <button
        onClick={() => navigate({ name: 'orderDetail', params: { id } })}
      />
    </>
  )
}
```

### Link is built on NavLink

`Link` is built on the native `NavLink`, so `end`, `caseSensitive`, `className` / `style` functions, render-prop `children`, and the `active` / `aria-current` behavior are all preserved. The package **no longer exports** `NavLink` separately.

```tsx
<Link
  to="/order/detail/42"
  end
  className={({ isActive }) => (isActive ? 'active' : '')}
/>
```

### Navigate and useNavigate

```tsx
// declarative redirect
;<Navigate to={{ path: '/order/detail/[id]', params: { id: '42' } }} replace />

// imperative navigation; the numeric overload is preserved
navigate('/user/profile')
navigate({ path: '/user/[id]', params: { id } })
navigate(-1)
```

### Completion boundaries

- The string form offers completions for **static paths** (from the generated file's `patterns`, e.g. `/`, `/about`, `/lib`) while still accepting any string: external links (`https://…`), `tel:`, `mailto:`, and runtime-built URLs are unaffected.
- Dynamic routes with `[id]` **do not** appear in string completions — use the `{ path, params }` or `{ name, params }` form instead.
- The `{ path }` form only accepts **known path patterns** (the same list as `paths`); for a URL assembled at runtime, use the string form or the native `{ pathname, search, hash }` form.
- When `{ name }` uses an **explicitly configured name**, `params` falls back to a wide type: explicit names are unrelated to path patterns, so param keys cannot be derived.

## Vue side

The Vue side uses `vue-router`'s official **typed routes** (experimental, since `^4.4.0`): the enhancement package generates a `RouteNamedMap` declaration, so native `RouterLink`, `useRoute`, and `useRouter` get completions automatically — no component replacement needed.

```vue
<script setup lang="ts">
  // use the thin wrapper only for the [id] + params form
  import { Link, useNavigate } from '@onoxm/auto-router-preset-vue/navigation'

  const navigate = useNavigate()
</script>

<template>
  <!-- String form: identical to native RouterLink -->
  <Link to="/about">about</Link>

  <!-- The project's own [id] pattern: a wrong params key name is an error -->
  <Link :to="{ path: '/user/[userId]', params: { userId: '42' } }">user</Link>

  <!-- Native name form passes through as-is -->
  <Link :to="{ name: 'userDetail', params: { userId: '42' } }">user</Link>

  <button @click="navigate('/pricing')">pricing</button>
</template>
```

### The thin wrapper keeps the native experience

`Link` is a **thin wrapper** over `RouterLink`: every prop except `to`, the `v-slot` / `custom` slots, `replace` / `state`, and so on are forwarded untouched. Its types fully inherit `RouterLink`'s props and slots (`active-class`, `exact-active-class`, `aria-current-value`, `isActive`, `isExactActive`, etc.), so template completions and checks match the native component.

### Deliberate differences from React

vue-router natively supports `{ name, params }`, so nothing extra is compiled on the Vue side; only **derived names** (which default to the path and have no real `name` at runtime) need the main package's `virtual:onoxm-auto-router/meta` to resolve to a concrete path. Explicitly configured `name`s differ from path patterns and are handed to the native resolver directly.

### Type strictness

- `string` passes through untouched (external links and runtime-built URLs are not checked);
- `{ name }` is narrowed to the generated `RouteNamedMap`, and `params` keys are checked too;
- `{ path }` is as loose as native vue-router — it accepts any string, so a typo in a plain path only surfaces at runtime;
- The `[id]` pattern form completes the path and checks `params` key names, but a **missing** key is not caught by the type checker (vue-router itself treats `params` as optional and the resolver throws at runtime);
- Every form still ends up as a `RouteLocationRaw`, with `query` / `hash` / `replace` / `state` preserved.

::: warning After declaring RouteNamedMap
`useRoute()` without arguments returns the **union of all routes**, so `route.params` needs narrowing — pass the route name instead: `useRoute('/user/[id]')`.
:::

## Next steps

- [preset Output](/en/reference/preset): custom outputs, `PresetContext` fields, and behavior contracts
