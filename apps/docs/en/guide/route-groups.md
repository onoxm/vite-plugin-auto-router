# Route Groups

A directory name wrapped in parentheses is a **route group** (`(group)`). It is purely organizational and **does not occupy a URL segment**, so you can group pages without changing their final path:

```text
src/pages/
├── (marketing)/
│   ├── pricing.tsx        → /pricing
│   └── contact.tsx        → /contact
└── order/
    └── (detail)/
        └── [id].tsx       → /order/:id
```

- `(marketing)/pricing.tsx` and a top-level `pricing.tsx` produce **exactly the same** result: same final path, same position in the tree.
- Groups can be nested and may appear at any level. Group segments are stripped from the path first, and the remaining segments form the URL.
- Because the segment is stripped, a group is transparent to duplicate-path detection: `(a)/x` and `(b)/x` both resolve to `/x` and therefore **collide** — the plugin throws a duplicate-path error while building the route tree instead of silently overwriting.

## 404 / notfound cannot live inside a group

`(marketing)/404.tsx` resolves to the 404 path just like a top-level `404.tsx`, but a 404 page inside a group is almost always a mistake. The plugin **throws an error** instead of silently treating it as the global 404 (or clashing with an existing 404 and producing a confusing duplicate-path error).

Move the 404 page to the pages root. This constraint applies only to group directories — a normal subdirectory such as `pages/user/404.tsx` keeps its current behavior.

## Group metadata appears only in the preview

Group membership is internal metadata: `log.tree` appends `[group: marketing]` to the preview, and `log.json` adds a `group` field. It is **not** written into the generated `routes` array, so the framework side never sees unknown properties.

## Layouts in groups

A group directory can also hold a `__layout__`. The layout becomes a container for the group's subtree but does not occupy a URL segment — React emits a **pathless layout route** (a route object without a `path` key). To give it a URL segment, write an explicit `path` in the layout config (the escape hatch).

::: warning Vue does not support group layouts
vue-router requires a `path` on every record; a pathless container can only be written as `path: ''`, and a **top-level** `''` is normalized to `/` and shadows the home route (the shell renders, but its default child does not). A group itself contributes no real directory segment, so the container necessarily ends up at the top level with no parent route to nest it under — the plugin therefore **throws**.

Alternative: put the layout in a real directory (e.g. `user/__layout__.vue`), or write an explicit `path` in the group layout config (it will then occupy a URL segment). React is unaffected — a pathless layout occupies no URL.
:::

See [Directory Layouts](/en/guide/layouts) for details.
