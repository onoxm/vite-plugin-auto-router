# Directory Layouts `+layout`

Placing a `+layout.tsx` (React) or `+layout.vue` (Vue) file in a directory turns that directory into a **layout container** — a shell component wrapping the directory's entire subtree. Just add the layout file; the matching config file is **optional**:

| Framework | Layout file   | Config file         |
| --------- | ------------- | ------------------- |
| React     | `+layout.tsx` | `+layout.config.ts` |
| Vue       | `+layout.vue` | `+layout.meta.ts`   |

The config file is matched by `configPattern`, whose default is `/**/*.config.{js,ts,jsx,tsx}`. The Vue example below overrides it to `/**/*.meta.ts`.

::: warning Extension caveat
A React layout config **must** use an extension matched by the glob: `.config.ts` or `.config.js`, **not** `.config.tsx`. `+layout.config.tsx` will not be recognized.
:::

::: warning Legacy name `__layout__` is deprecated
Since 0.13 the reserved layout name is `+layout` (e.g. `+layout.tsx` / `+layout.vue` / `+layout.config.ts`). The old `__layout__` name still works, but the build emits a one-time deprecation warning, and it will be **removed in 1.0**. Having both names in the same directory throws an error.
:::

A `+layout` file **does not generate its own route**; instead it attaches the layout component plus layout config to the directory's container node.

## Preserving the index layer

`+layout` makes the shell and the page **two separate files**:

- The shell component (`+layout.tsx`) and the subtree-level config (`+layout.config.ts`) land on the **container node**;
- The page's own component (`index.tsx`) and its `index.config.ts` land on the **index child route**.

`type: 'wrap'`, by contrast, hoists the page's extra props onto the parent and swallows the index layer, so the shell and the page cannot be separated.

## URL segment

- A normal directory **inherits its URL segment**: `user/+layout.tsx` → container `path: 'user'`.
- A **group directory** (e.g. `(marketing)/+layout.tsx`) has no directory-derived segment, so React emits a **pathless layout route** (no `path` key). Vue cannot express such a container, and the plugin throws; see [Route Groups](/en/guide/route-groups#layouts-in-groups).
- **Escape hatch**: inside a group directory, write an explicit `path` in the layout config to set the URL segment. For example, `(user)/+layout.config.ts` with `path: '/user'` behaves like `user/+layout`. A literal is required here: **an empty string throws** — "occupying no segment" is already the default behavior of a group directory, and there is no such declaration in the config.

Nested groups produce nested containers. The `path` field (including the `[currentPath]` placeholder) applies to the container node, exactly like `type: 'wrap'`.

## Directory structure

```text
src/pages/
├── __root__.tsx
├── (marketing)/
│   ├── +layout.tsx
│   ├── pricing.tsx               # → /pricing
│   └── (legal)/
│       ├── +layout.tsx
│       └── terms.tsx             # → /terms
├── user/
│   ├── +layout.tsx            # → /user
│   ├── +layout.config.ts      # subtree-level config (loader / handle / path)
│   ├── index.tsx                 # → /user (optional)
│   └── settings.tsx              # → /user/settings
└── 404.tsx
```

Generated route tree:

::: code-group

```tsx [React]
// normal directory: user/+layout.tsx
{
  path: 'user',
  element: <UserLayout />,        // layout config lands here
  children: [
    { index: true, element: <UserIndex /> },  // index layer preserved
    { path: 'settings' }
  ]
}

// group directory: (marketing)/+layout.tsx → pathless
{
  element: <MarketingLayout />,
  children: [
    { path: 'pricing' },
    { element: <LegalLayout />, children: [{ path: 'terms' }] }
  ]
}
```

```ts [Vue]
// normal directory: user/+layout.vue
{
  path: 'user',
  component: UserLayout,
  children: [
    { path: '', component: UserIndex },
    { path: 'settings' }
  ]
}
```

:::

::: tip Vue's index representation
vue-router has no `index` concept; an exact match on `/user` is expressed by a default child route with an empty `path`.
:::

## Root `+layout`

A `+layout` in the pages root becomes the **root container and replaces `__root__`**, and top-level `404` / `notfound` nests inside it (exactly as with `__root__`).

A root `+layout` and `__root__` **cannot coexist**; the plugin throws. With `keepRoot: true`, `__root__` is kept as a plain route, so there is no conflict.

## Error cases

| Case                                                                              | Description                                                                        |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Multiple layout files resolving to the **same directory**                         | At most one layout per directory                                                   |
| A `type` field in a layout config file                                            | A layout is always a shell; remove the field                                       |
| `[currentPath]` in a group directory's layout config                              | A group has no derived path; use a literal instead                                 |
| An empty string `path` in a group layout config                                   | "No segment" is the group default; it cannot and need not be declared              |
| `+layout` in a pure group directory in a Vue project (without an explicit `path`) | vue-router cannot express a top-level container that occupies no segment           |
| `asIndex: true` in a layout config                                                | A layout is itself the shell; "push down into an index child route" does not exist |

## Migrating from `type: 'wrap'`

| Aspect        | `type: 'wrap'`                                       | `+layout`                                                |
| ------------- | ---------------------------------------------------- | -------------------------------------------------------- |
| URL segment   | Inherits the page's directory (hoisted)              | Inherits the directory; group → pathless                 |
| Shell vs page | One file — the page doubles as the shell             | Two files — `+layout` shell and page are separate        |
| Index layer   | Swallowed (the index layer is removed)               | **Preserved** (the index child route is kept)            |
| Config files  | `index.config.ts` carries both                       | `+layout.config.ts` (subtree) + `index.config.ts` (page) |
| Status        | Deprecated — works, but not recommended for new code | Recommended                                              |

Migration steps:

1. Move the shell markup from `index.tsx` into `+layout.tsx`;
2. Move subtree-level fields (`loader` / `handle` / `path`, etc.) from `index.config.ts` into `+layout.config.ts`, and drop `type: 'wrap'`;
3. To keep an exact page at the directory path, add a new `index.tsx`;
4. If the directory only has child pages (no page of its own), no new `index.tsx` is needed.

`type: 'wrap'` behaves unchanged in 0.11.x–0.12.x (no warning, no behavior change) and is planned for removal after 0.12.0.
