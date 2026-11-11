# Pages and Directories

## Page component identification rules

A single directory may contain both pages and regular components; the identification rules differ per framework.

### React projects

- **Page components**: components in the pages folder that use a **default export** (`export default`)
- **Regular components**: components in the pages folder that use a **named export** (`export const`)

### Vue projects

- **Page components**:
  - **Direct child components** of the pages folder (e.g. `src/views/about.vue`)
  - In nested folders, only `index.vue` (e.g. `src/views/a/b/index.vue`)
- **Regular components**: files in nested folders that are not `index.vue` (e.g. `src/views/a/b.vue`)

## Ignored directories

When scanning `pagesDir`, the following directory names are skipped (as is every directory starting with `.`); files inside them **never become routes**:

| Category             | Directory names                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Dependencies / VCS   | `node_modules`, `.git`, `.hg`, `.svn`, `.github`, `.vscode`, `.idea`                                            |
| Build output / tests | `dist`, `build`, `out`, `.next`, `.nuxt`, `.cache`, `.turbo`, `.vite`, `test`, `tests`, `__tests__`, `__test__` |

The second group of names has nothing to do with pages, so skipping one emits a warning (listing the skipped directories, each directory reported once); obvious skips such as `node_modules` stay silent.

::: warning Directory name rules cannot be disabled
If you really need pages under a directory named `test` / `build`, rename it (e.g. `views/acceptance/`).
:::

## Special pages

| File                | Result                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `home`              | Path automatically converted to `/`, used as the home route (`keepHome` disables this conversion)                   |
| `404` / `notfound`  | Path automatically converted to the 404 route (React: `/*`, Vue: `/:pathMatch(.*)*`)                                |
| `__root__`          | Acts as the root route container wrapping all other routes. **Deprecated**; superseded by a root-level `__layout__` |
| `__layout__` (root) | Becomes the root container and replaces `__root__`; the two **cannot coexist** — having both throws                 |

About the 404 page:

- When `__root__` is the active root container (the default), the 404 route becomes the **last child** of the root route, so it reuses the root layout.
- Otherwise (no `__root__` page, or `keepRoot: true`), it is a standalone top-level route, not nested under any parent.
- A 404 / notfound page is **not allowed** inside a route group directory; see [Route Groups](/en/guide/route-groups).

## Example directory structure

::: code-group

```text [React]
src/
├── pages/
│   ├── index.tsx
│   ├── __root__.tsx        # deprecated, prefer __layout__.tsx
│   ├── 404.tsx
│   └── user/
│       ├── index.tsx
│       ├── index.config.ts
│       ├── [id].tsx
│       └── [id].config.ts
```

```text [Vue]
src/
├── views/
│   ├── 404.vue
│   ├── home/
│   │   ├── index.vue
│   │   └── index.meta.ts
│   └── user/
│       ├── index.vue
│       ├── index.meta.ts
│       ├── [id].vue
│       └── [id].meta.ts
```

:::

In the example above, `user/[id].tsx` maps to the path `/user/:id` (React) and `/user/:id` (Vue). The path pattern is written as `[id]` in page configs, generated files, and enhancement packages, and the plugin converts it to each framework's native syntax.

## Related

- [Route Groups](/en/guide/route-groups)
- [Directory Layouts](/en/guide/layouts)
- [Page Config](/en/reference/page-config)
