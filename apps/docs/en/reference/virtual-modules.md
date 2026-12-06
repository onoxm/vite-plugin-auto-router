# Virtual Modules and Type Injection

## Virtual modules

Route code is **always** served in-memory through the Vite virtual module `virtual:onoxm-auto-router/react` (or `/vue`) and is **never written to disk**. The only files that can appear on disk are `preset` outputs (such as an enhancement package's generated type file).

```ts
// src/router/index.ts
import { createBrowserRouter } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

export const router = createBrowserRouter(routes)
```

Page config files also import `defineConfig` from the virtual module:

```ts
// src/pages/user/index.config.ts
import { defineConfig } from 'virtual:onoxm-auto-router/react'

export default defineConfig({
  type: 'single'
})
```

`RouteConfig` is the **type export** used by inline page config and standalone config modules. Import it with `import type`; it never reaches the runtime output:

```ts
import type { RouteConfig } from 'virtual:onoxm-auto-router/react'

export const routeConfig: RouteConfig = {
  path: '/about'
}
```

## Must-read for first use

During the `configResolved` hook after Vite starts, the plugin injects the following line into `vite-env.d.ts`:

```ts
/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />
```

If the build script runs `tsc` before `vite build` (e.g. `tsc -b && vite build`), the **first** build may fail because `tsc` cannot resolve `virtual:onoxm-auto-router/*`.

**Fix**: run `vite dev` or `vite build` once so the plugin updates `vite-env.d.ts`, then commit that file to version control; subsequent builds all pass.

## Type injection rules

Injection is a base capability and **does not depend on any generated file**: projects without `preset` only gain this one line and no extra files.

| Scenario                                                 | Behavior                                                |
| -------------------------------------------------------- | ------------------------------------------------------- |
| `typesDir` configured                                    | Uses `<typesDir>/vite-env.d.ts`, created when missing   |
| `vite-env.d.ts` found upward from `pagesDir`             | Appends to the nearest one                              |
| `src/vite-env.d.ts` already contains the types reference | Skipped, content unchanged (idempotent)                 |
| `src/vite-env.d.ts` exists but lacks the types reference | Appended after a blank line                             |
| Root `vite-env.d.ts` exists but no `src/` one            | Appended to the root file                               |
| Neither exists, `src/` directory present                 | Creates `src/vite-env.d.ts` and writes the reference    |
| Neither exists, no `src/` directory                      | Creates root `vite-env.d.ts` and writes the reference   |
| Any injection error                                      | Only warns, does not throw, does not block Vite startup |

::: warning Injection rewrites a version-controlled file
If you do not want the plugin to touch your source tree, set `injectTypes: false` (you then need to declare the virtual module types yourself).
:::

## Enhancement package output

When an enhancement package is configured (`@onoxm/auto-router-preset-react` / `-vue`), it writes its type augmentation to `onoxm-auto-router.d.ts` in the **types directory** (i.e. `src/onoxm-auto-router.d.ts` in Vite templates).

- That directory is already inside `tsconfig.include`, so **no** `/// <reference path>` needs to be appended — there is only one layer of reference;
- The `onoxm-` prefix keeps the file from overwriting a same-named file of your own;
- The generated file is rewritten by the enhancement package whenever route metadata changes; add it to your formatter's ignore list.

## Build and SSR compatibility

The virtual module works in both `vite dev` and `vite build` (including SSR builds) and is resolved like an ordinary source file during the build phase. The generated route code is pure data (no browser API dependencies), so it is compatible with server-side rendering environments.

The plugin does not provide an SSR-specific entry: in a React SSR scenario, the server entry needs `createStaticRouter` instead of `createBrowserRouter`.
