# ono-auto-router

File-based routing for Vite — write pages, get a typed route tree. React (react-router) and Vue (vue-router) share the same directory conventions.

English | [中文](./README.zh-CN.md)

📖 **Documentation: https://onoxm.github.io/vite-plugin-auto-router/en/**

## Packages

| Package                                                              | Description                                                                                       |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [`@onoxm/vite-plugin-auto-router`](packages/plugin/README.md)        | The plugin: builds the route tree from `src/pages` and serves it as `virtual:onoxm-auto-router/*` |
| [`@onoxm/auto-router-preset-react`](packages/preset-react/README.md) | Optional: typed `Link` / `Navigate` / `useNavigate` / `useParams` for React                       |
| [`@onoxm/auto-router-preset-vue`](packages/preset-vue/README.md)     | Optional: the same API for Vue, forwarding `RouterLink` props and slots                           |

## Quick start

```bash
pnpm add -D @onoxm/vite-plugin-auto-router
```

```ts
// vite.config.ts
import react from '@vitejs/plugin-react'
import autoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [react(), autoRouter()]
})
```

Any file under `src/pages` becomes a route: `src/pages/index.tsx` → `/`, `src/pages/user/[id].tsx` → `/user/:id`. See the [getting started guide](https://onoxm.github.io/vite-plugin-auto-router/en/guide/getting-started) for Vue, layouts, and route groups.

## Repository layout

```
packages/
  plugin/          the Vite plugin (published)
  preset-react/    React type augmentation (published)
  preset-vue/      Vue type augmentation (published)
  test/            unit and integration tests
  ts-config/       shared tsconfig presets
apps/
  docs/            VitePress documentation site
  react-test/      React project for manual testing
  react-js-test/   the same, in JavaScript
  vue-test/        Vue project for manual testing
  vue-js-test/     the same, in JavaScript
docs/              internal engineering notes
.changeset/        release metadata
```

## Development

Requires Node `^20.19.0 || >=22.12.0` and pnpm 9+.

```bash
pnpm install
pnpm test              # unit and integration tests
pnpm typecheck         # type-check every package
pnpm build             # build every package
pnpm preflight         # fmt + typecheck + coverage + build, run before pushing
pnpm dev:react-test    # start a test app (react-test / vue-test / *-js-test)
pnpm docs:dev          # start the documentation site
```

## Releasing

Releases are driven by [changesets](https://github.com/changesets/changesets):

```bash
pnpm changeset         # record which packages change and at what level
pnpm version-package   # bump versions and rewrite CHANGELOG.md
pnpm release           # run preflight, then publish to npm
```

- The default branch is `master`; the docs site only deploys from it.
- The two enhancement packages version independently during 0.x and rejoin the main package at 1.0.

## License

[MIT](./LICENSE) © 2026 onoxm
