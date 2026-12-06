# 目录布局 `+layout`

在目录中放置 `+layout.tsx`（React）或 `+layout.vue`（Vue）文件，即可把该目录变为**布局容器**——一个包裹该目录整棵子树的壳组件。只需添加布局文件，配套的配置文件是**可选**的：

| 框架  | 布局文件      | 配置文件            |
| ----- | ------------- | ------------------- |
| React | `+layout.tsx` | `+layout.config.ts` |
| Vue   | `+layout.vue` | `+layout.meta.ts`   |

配置文件由 `configPattern` 匹配，默认值为 `/**/*.config.{js,ts,jsx,tsx}`。下面的 Vue 示例把它覆盖为 `/**/*.meta.ts`。

::: warning 扩展名注意
React 布局配置**必须**使用被 glob 匹配的扩展名：`.config.ts` 或 `.config.js`，**而不是** `.config.tsx`。`+layout.config.tsx` 不会被识别。
:::

::: warning 旧名 `__layout__` 已弃用
0.13 起布局文件的保留名改为 `+layout`（如 `+layout.tsx` / `+layout.vue` / `+layout.config.ts`）。旧名 `__layout__` 仍然可用，但构建时会输出一次性弃用告警，并将在 **1.0 移除**。同一目录同时存在两种名字会直接报错。
:::

`+layout` 文件**不会生成自己的路由**，而是把布局组件 + 布局配置挂载到目录的容器节点上。

## 保留 index 层

`+layout` 让壳与页面成为**两个独立文件**：

- 壳组件（`+layout.tsx`）与子树级配置（`+layout.config.ts`）落在**容器节点**上；
- 页面自身组件（`index.tsx`）与其 `index.config.ts` 落在 **index 子路由**上。

而 `type: 'wrap'` 会把页面的额外属性上提到父级、并吞掉 index 层，因此壳与页面无法拆分。

## URL 段

- 普通目录**继承其 URL 段**：`user/+layout.tsx` → 容器 `path: 'user'`。
- **分组目录**（如 `(marketing)/+layout.tsx`）没有从目录派生的段，因此 React 生成**无 path 的布局路由**（不含 `path` 键）。Vue 无法表达这种容器，插件会直接报错，见[路由分组](/guide/route-groups#分组中的布局)。
- **逃生舱**：在分组目录内，于布局配置中显式写入 `path` 即可指定 URL 段。例如 `(user)/+layout.config.ts` 写入 `path: '/user'`，行为与 `user/+layout` 相同。这里必须写字面量：**写空串会报错**——「不占段」本就是分组目录的默认行为，配置里没有「声明不占段」这件事。

嵌套分组会产生嵌套容器。`path` 字段（含 `[currentPath]` 占位符）作用于容器节点，与 `type: 'wrap'` 完全一致。

## 目录结构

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
│   ├── +layout.config.ts      # 子树级配置（loader / handle / path）
│   ├── index.tsx                 # → /user（可选）
│   └── settings.tsx              # → /user/settings
└── 404.tsx
```

生成的路由树：

::: code-group

```tsx [React]
// 普通目录：user/+layout.tsx
{
  path: 'user',
  element: <UserLayout />,        // 布局配置落在这里
  children: [
    { index: true, element: <UserIndex /> },  // index 层保留
    { path: 'settings' }
  ]
}

// 分组目录：(marketing)/+layout.tsx → 无 path
{
  element: <MarketingLayout />,
  children: [
    { path: 'pricing' },
    { element: <LegalLayout />, children: [{ path: 'terms' }] }
  ]
}
```

```ts [Vue]
// 普通目录：user/+layout.vue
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

::: tip Vue 的 index 表达
vue-router 没有 `index` 概念；对 `/user` 的精确匹配通过一个 `path` 为空的默认子路由来表达。
:::

## 根 `+layout`

pages 根目录下的 `+layout` 会成为**根容器并取代 `__root__`**，顶层 `404` / `notfound` 会嵌套其中（与 `__root__` 时完全一致）。

根 `+layout` 与 `__root__` **不能共存**，插件会抛错。设置 `keepRoot: true` 后，`__root__` 会作为普通路由保留，因此不冲突。

## 会报错的情况

| 情况                                                      | 说明                                                  |
| --------------------------------------------------------- | ----------------------------------------------------- |
| 多个布局文件解析到**同一目录**                            | 每个目录最多一个布局                                  |
| 布局配置文件中出现 `type` 字段                            | 布局始终是壳组件，请移除该字段                        |
| 分组目录的布局配置使用 `[currentPath]`                    | 分组没有派生路径，请改用字面量                        |
| 分组布局配置写空串 `path`                                 | 「不占段」是分组默认行为，无需也不能声明              |
| Vue 项目在纯分组目录中使用 `+layout`（且未写显式 `path`） | vue-router 无法表达不占段的顶层容器                   |
| 布局配置中写 `asIndex: true`                              | 布局本身就是外壳，不存在「下推成 index 子路由」这回事 |

## 从 `type: 'wrap'` 迁移

| 维度       | `type: 'wrap'`                 | `+layout`                                              |
| ---------- | ------------------------------ | ------------------------------------------------------ |
| URL 段     | 继承页面所在目录（上提）       | 继承目录；分组 → 无 path                               |
| 壳 vs 页面 | 一个文件——页面同时充当壳       | 两个文件——`+layout` 壳与页面分离                       |
| index 层   | 被吞掉（index 层被移除）       | **被保留**（index 子路由保留）                         |
| 配置文件   | `index.config.ts` 同时承载两者 | `+layout.config.ts`（子树）+ `index.config.ts`（页面） |
| 状态       | 已废弃——可用，但新代码不推荐   | 推荐                                                   |

迁移步骤：

1. 把 `index.tsx` 中的壳标记移到 `+layout.tsx`；
2. 把子树级字段（`loader` / `handle` / `path` 等）从 `index.config.ts` 移到 `+layout.config.ts`，并去掉 `type: 'wrap'`；
3. 若想在该目录路径上保留精确页面，新增一个 `index.tsx`；
4. 若目录只有子页面（自身没有页面），则无需新增 `index.tsx`。

`type: 'wrap'` 在 0.11.x–0.12.x 中行为不变（无警告、无行为变更），计划在 0.12.0 之后移除。
