# 页面配置

页面配置文件与页面组件**同名同目录**，扩展名由 `configPattern` 决定（默认 `/**/*.config.{js,ts,jsx,tsx}`）：

```text
src/pages/user/index.tsx
src/pages/user/index.config.ts   # 作用于 /user 这条路由
```

> 也可以把配置直接写在页面文件里（`export const routeConfig = {...}`），见[内联页面配置](/guide/pages)。两者互斥，不能同时存在。

## 可用字段

页面配置分别继承各框架的路由类型：

- **React**：继承 `RouteObject`，移除 `Component`、`element`、`children`、`index`；
- **Vue**：继承 `RouteRecordRaw`，移除 `component`、`children`。

在此基础上新增：

| 选项      | 类型                 | 默认值      | 说明                                                       |
| --------- | -------------------- | ----------- | ---------------------------------------------------------- |
| `type`    | `'single' \| 'wrap'` | `'single'`  | 路由类型。**已废弃**——请使用 `__layout__`                  |
| `path`    | `string`             | `undefined` | 路由路径，支持 `[currentPath]` 占位符；**不能为空串**      |
| `asIndex` | `boolean`            | `undefined` | 把该叶子页面下推为其自身 path 下的 index 子路由            |
| `name`    | `string`             | `undefined` | 唯一路由名；默认等于解析后的路径，须为非空字符串且全局唯一 |
| `*`       | `any`                | `any`       | 其余字段继承自框架原生路由类型                             |

::: warning 默认导出与具名 `routeConfig`
配置文件使用 `export default`；也支持与页面内联同名的具名写法 `export const routeConfig = ...`（迁移功能会生成这种写法）。其他具名导出仍不受支持：插件会跳过该文件并显示警告。
:::

## `type`

### `single`

默认值。该页面组件作为独立路由生成。

### `wrap`（已废弃）

该页面组件作为父路由容器包裹其下的子路由。**新代码请改用 [`__layout__`](/guide/layouts)**——它会保留 index 层，壳与页面可以拆成两个文件。

`type: 'wrap'` 在 0.11.x–0.12.x 中行为不变（无警告、无行为变更），计划在 0.12.0 之后移除。

## `path`

`path` 覆盖目录派生的路径，支持用 `[currentPath]` 引用当前路径：

```ts
// src/pages/user/index.config.ts
export default defineConfig({
  // 将 /user 替换为 /users/v2
  path: '/users/v2'
})

export default defineConfig({
  // 将 /user 替换为 /user/v2
  path: '[currentPath]/v2'
})
```

::: danger 空串 `path` 直接报错
空串不表达任何意图——路由 path 恒由目录派生（分组目录则压根没有段），配置里的空串只会被下游的真值判断丢掉，所以插件改为**报错并点名文件**（页面配置与 `__layout__.config.*` 一视同仁）。

- 想表达「不占 URL 段」：用[路由分组](/guide/route-groups)；
- 想让页面精确匹配自身 path：[`asIndex: true`](#asindex)；
- 想停用这份配置：直接删掉配置文件（它本来就是可选的）。
  :::

## `asIndex`

默认情况下，**叶子**页面直接产出 `{ path, element }`，不会多套一层 index 子路由。若想让某个页面「占住自己的 path、内容落在 index 层」，在它的配置里写 `asIndex: true`：

```ts
// src/pages/about.config.ts
export default defineConfig({
  asIndex: true
})
```

生成的产物按各框架的原生规则表达 index 子路由：

::: code-group

```ts [React]
{ path: '/about', children: [{ index: true, element: About }] }
```

```ts [Vue]
{ path: '/about', children: [{ path: '', component: About }] }
```

:::

几点说明：

- **只对叶子页面有意义**：页面确有子路由时本就会拆，此时 `asIndex` 不改变结果；写 `false` 等同于未设置。
- **写错位置会直接报错**：写在 `__layout__.config.*` 布局配置里，或与 `type: 'wrap'` 同时出现，都会抛错——布局与 wrap 页面本身就是外壳，不存在「把自己下推成 index 子路由」这件事。
- React 的页面配置里**不能**直接写 `index`：`index` 是 react-router 的产物字段，不是配置入口，表达同一意图请用 `asIndex`。

## `name`

默认路由名等于解析后的最终路径（剥掉 `(group)` 段、应用 `path` 改名之后的结果），因此 `path` 改名时 name 也跟着变。

要真正解耦，显式写 `name`：

```ts
export default defineConfig({
  path: '/users/v2',
  name: 'userIndex' // 之后 path 怎么改，{ name: 'userIndex' } 都指向这条路由
})
```

约束：

- 必须是非空字符串；
- 全局唯一，解析后重复会在生成期直接报错，不留到运行时；
- 使用显式 `name` 时，增强包的 `{ name, params }` 形态无法从路径推导参数键，`params` 回退为宽类型。

## React 的 hydrate 字段

`hydrateFallbackElement` 与 `HydrateFallback` 会让该页面切换为 React Router 的 `lazy` 模式，详见 [React 项目](/guide/react#hydratefallbackelement-hydratefallback)。
