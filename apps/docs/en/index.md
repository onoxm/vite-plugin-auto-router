---
layout: home

hero:
  name: ono auto router
  text: One page directory, two framework routers
  tagline: A Vite plugin that generates routes for React and Vue — convention-based pages, route groups, directory layouts, typed navigation
  actions:
    - theme: brand
      text: Getting Started
      link: /en/guide/getting-started
    - theme: alt
      text: Reference
      link: /en/reference/options

features:
  - title: Convention-based pages
    details: Directories are routes. home, 404, [id], (group), and __layout__ are all expressed by file and directory names, so you never hand-write a route table.
  - title: Consistent across frameworks
    details: React and Vue share the same conventions and options, and the two enhancement packages expose the same navigation APIs.
  - title: Virtual module only
    details: Route code is always served in-memory by virtual:onoxm-auto-router/{react|vue} and is never written to disk.
  - title: Typed navigation
    details: Optional enhancement packages generate route metadata so paths, params, and named routes get completions and checks in Link and useNavigate.
  - title: Zero-config HMR
    details: Added, removed, or renamed pages are reflected in the route tree immediately, with no dev server restart.
  - title: Incremental migration
    details: "type: 'wrap' and __root__ still work, so you can migrate to __layout__ directory by directory."
---

## What it solves

As the number of pages grows, a hand-written route table turns into pure noise: adding a page means editing an import and a route object, and paths gradually drift away from the directory structure. This plugin treats the directory structure as the single source of truth, generates routes at build time, and lets page configs keep access to React Router / Vue Router's native fields.

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import autoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [react(), autoRouter()]
})
```

```ts
// src/router/index.ts
import { createBrowserRouter } from 'react-router'
import { routes } from 'virtual:onoxm-auto-router/react'

export const router = createBrowserRouter(routes)
```

## Package structure

| Package                           | Purpose                                                                 |
| --------------------------------- | ----------------------------------------------------------------------- |
| `@onoxm/vite-plugin-auto-router`  | Main plugin; generates route code and the virtual module                |
| `@onoxm/auto-router-preset-react` | Optional: React type generation and `Link` / `Navigate` / `useNavigate` |
| `@onoxm/auto-router-preset-vue`   | Optional: Vue type generation and `Link` / `useNavigate`                |

## Start here

- First time here: [Getting Started](/en/guide/getting-started)
- Learn the directory conventions: [Pages and Directories](/en/guide/pages), [Route Groups](/en/guide/route-groups), [Directory Layouts](/en/guide/layouts)
- Enable path completions: [Typed Navigation](/en/guide/typed-navigation)
- Upgrade from an older version: [Version Migration](/en/migration/)
