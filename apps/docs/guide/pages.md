# 页面与目录

## 页面组件判定规则

同一个目录下可能同时存在「页面」和「普通组件」，判定规则按框架区分。

### React 项目

- **页面组件**：在页面文件夹中使用**默认导出**（`export default`）的组件
- **普通组件**：在页面文件夹中使用**具名导出**（`export const`）的组件

### Vue 项目

- **页面组件**：
  - 页面文件夹的**直接子组件**（如 `src/views/about.vue`）
  - 嵌套文件夹中必须是 `index.vue`（如 `src/views/a/b/index.vue`）
- **普通组件**：嵌套文件夹中非 `index.vue` 的文件（如 `src/views/a/b.vue`）

## 被忽略的目录

扫描 `pagesDir` 时会跳过下列目录名（以及所有以 `.` 开头的目录），其中的文件**不会生成路由**：

| 类别            | 目录名                                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| 依赖 / 版本控制 | `node_modules`、`.git`、`.hg`、`.svn`、`.github`、`.vscode`、`.idea`                                            |
| 构建产物 / 测试 | `dist`、`build`、`out`、`.next`、`.nuxt`、`.cache`、`.turbo`、`.vite`、`test`、`tests`、`__tests__`、`__test__` |

第二类目录名与「页面」语义无关，因此被跳过时会输出一条 warn（列出被跳过的目录，同一目录只提示一次）；`node_modules` 这类跳过是显然的，不提示。

::: warning 目录名规则不可关闭
若确实需要把页面放在名为 `test` / `build` 的目录下，请换个名字（如 `views/acceptance/`）。
:::

## 特殊页面

| 文件                   | 结果                                                                   |
| ---------------------- | ---------------------------------------------------------------------- |
| `home`                 | 路径自动转换为 `/`，作为首页路由（可用 `keepHome` 关闭这一转换）       |
| `404` / `notfound`     | 路径自动转换为 404 路由（React 为 `/*`，Vue 为 `/:pathMatch(.*)*`）    |
| `__root__`             | 作为根路由容器包裹所有其他路由。**已废弃**，由根目录 `__layout__` 取代 |
| `__layout__`（根目录） | 成为根容器并取代 `__root__`；二者**不能共存**，同时存在会报错          |

关于 404 页面：

- 当 `__root__` 生效为根容器时（默认），404 路由会作为根路由的**最后一个子路由**，因此复用根布局。
- 其余情况（无 `__root__` 页面或 `keepRoot: true`），它独立位于路由表顶层，不嵌套于任何父路由。
- 路由分组目录内**不允许**放 404 / notfound，见[路由分组](/guide/route-groups)。

## 目录结构示例

::: code-group

```text [React]
src/
├── pages/
│   ├── index.tsx
│   ├── __root__.tsx        # 已废弃，推荐改为 __layout__.tsx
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

上例中 `user/[id].tsx` 对应路径 `/user/:id`（React）与 `/user/:id`（Vue）。路径模式在页面配置、生成件与增强包中统一写作 `[id]`，最终由插件转换成各框架的原生语法。

## 相关

- [路由分组](/guide/route-groups)
- [目录布局](/guide/layouts)
- [页面配置](/reference/page-config)
