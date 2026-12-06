# 版本迁移

## 0.9.x → 0.10.0

v0.10.0 是一次清理版本，以下选项已移除，请直接从 `vite.config.ts` 中删除：

| 移除选项        | 迁移方式                                    |
| --------------- | ------------------------------------------- |
| `virtualModule` | 不再需要，虚拟模块现在是唯一模式            |
| `routesFile`    | 不再需要，路由不再写入磁盘                  |
| `hmr`           | 不再需要，HMR 默认启用                      |
| `hmrDebounceMs` | 不再需要                                    |
| `dryRun`        | 使用 `log: 'tree'` / `log: 'json'` 预览替代 |
| `onGenerated`   | 不再需要                                    |

::: code-group

```ts [0.9.x]
autoRouter({
  virtualModule: true,
  hmr: true,
  dryRun: false
})
```

```ts [0.10.0+]
autoRouter() // 如果不需要其他选项
// 或
autoRouter({ log: 'tree' }) // 如果需要预览
```

:::

## 0.10.x → 0.11.0

0.11.0 引入 `__layout__`（0.13 起更名为 `+layout`，旧名仍兼容）、`(group)` 与 `asIndex`，**不改变任何现存行为**（`type: 'wrap'` 原样保留），但有三个边界需要知道：

1. 布局保留名（当时为 `__layout__`，现为 `+layout`）从普通页面变为**保留名**——之前使用该名字的页面文件不再作为页面生成路由；
2. `(group)` 目录**不再产生字面 URL 段**；
3. **叶子页面不再多套一层 index 子路由外壳**：

   ```ts
   // 0.10.x
   { path: '/about', children: [{ path: '', index: true, element }] }
   // 0.11.0+
   { path: '/about', element }
   ```

   有真实子节点的节点产物不变；确实需要 index 层的页面显式写 `asIndex: true`。

## 0.11.x → 0.12.0

0.12.0 新增两项能力，并且都**只在你显式启用时生效**：

| 能力             | 启用方式                                                              | 说明                                                    |
| ---------------- | --------------------------------------------------------------------- | ------------------------------------------------------- |
| 类型安全导航     | 安装 `@onoxm/auto-router-preset-react` / `-vue`，把 `preset` 传给插件 | 生成 `onoxm-auto-router.d.ts`，让导航获得路径与参数补全 |
| 自定义元信息产物 | 给 `preset` 传自己的函数                                              | 见 [preset 元信息输出](/reference/preset)               |

同时新增插件选项 `typesDir`，用于显式指定 `vite-env.d.ts` 与生成件的目录（未配置时自动探测）。

## 0.12.x → 0.13.x

布局文件的保留名由 `__layout__` 改为 `+layout`：

```text
src/pages/__layout__.tsx  →  src/pages/+layout.tsx
```

- 旧名 `__layout__` 仍可用，构建时会输出一次性弃用告警；
- 同一目录同时存在 `+layout` 与 `__layout__` 会报错；
- 旧名将在 **1.0** 移除。

开启 [`migrateConfig`](/reference/options#migrateconfig) 后，迁移会连同配置内联一起自动完成上述重命名（`dry-run` 只预览）。

## `type: 'wrap'` → `+layout`

`type: 'wrap'` 会把页面的额外属性上提到父级并吞掉 index 层，壳与页面无法拆分。`+layout` 让两者成为独立文件：

| 维度       | `type: 'wrap'`                 | `+layout`                                              |
| ---------- | ------------------------------ | ------------------------------------------------------ |
| URL 段     | 继承页面所在目录（上提）       | 继承目录；分组 → 无 path                               |
| 壳 vs 页面 | 一个文件——页面同时充当壳       | 两个文件——`+layout` 壳与页面分离                       |
| index 层   | 被吞掉                         | **被保留**                                             |
| 配置文件   | `index.config.ts` 同时承载两者 | `+layout.config.ts`（子树）+ `index.config.ts`（页面） |

迁移步骤：

1. 把 `index.tsx` 中的壳标记移到 `+layout.tsx`；
2. 把子树级字段（`loader` / `handle` / `path` 等）从 `index.config.ts` 移到 `+layout.config.ts`，并去掉 `type: 'wrap'`；
3. 若想在该目录路径上保留精确页面，新增一个 `index.tsx`；
4. 若目录只有子页面（自身没有页面），则无需新增 `index.tsx`。

::: warning 时间线
`type: 'wrap'` 在 0.11.x–0.12.x 中行为不变（无警告、无行为变更），计划在 0.12.0 之后移除。新代码请直接使用 `+layout`，详见[目录布局](/guide/layouts)。
:::

## `__root__` → 根目录 `+layout`

`__root__` 与 `keepRoot` 已废弃，由 pages 根目录的 `+layout` 取代：

```text
src/pages/__root__.tsx  →  src/pages/+layout.tsx
```

开启 [`migrateConfig`](/reference/options#migrateconfig) 时会自动完成这次重命名（`__root__.config.*` 一起改名并内联）；`keepRoot: true` 时跳过，因为此时 `__root__` 是被有意保留的普通路由。

行为差异：根 `+layout` 就是根容器，顶层 `404` / `notfound` 会嵌套其中，与 `__root__` 时完全一致。但两者**不能共存**，同时存在会报错；设置 `keepRoot: true` 后 `__root__` 会作为普通路由保留，因此不冲突。

`__root__` 与 `keepRoot` 计划在 0.12.0 之后移除。

## `log` → `preset: log.tree` / `log.json`

旧 `log` 选项已废弃，推荐改用内置日志预设：

```ts
// 旧写法：每次生成都打印
autoRouter({ log: 'tree' })

// 新写法：只在路由结构变化时打印
import { log } from '@onoxm/vite-plugin-auto-router/log'
autoRouter({ preset: log.tree })
```

两者输出内容逐字节一致。旧 `log` 保持原有行为不变，仅标记为废弃；同时传 `log` 与日志标记、或重复传两个日志标记时会直接报错。
