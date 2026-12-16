# 插件选项

| 选项            | 类型                             | 默认值                         | 说明                                                                                                                                                                                                                           |
| --------------- | -------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `framework`     | `'react' \| 'vue'`               | `'react'`                      | 框架类型（通常由导入路径自动确定，无需手动配置）                                                                                                                                                                               |
| `pagesDir`      | `string`                         | `'./src/pages'`                | 页面目录                                                                                                                                                                                                                       |
| `keepHome`      | `boolean`                        | `false`                        | 是否保留 `home` 页面（关闭「自动转换为 `/`」）                                                                                                                                                                                 |
| `keepRoot`      | `boolean`                        | `false`                        | 是否保留 `__root__` 页面。**已废弃**——仅用于控制已废弃的 `__root__` 行为，将随它一并移除                                                                                                                                       |
| `lazy`          | `boolean`                        | `true`                         | 是否启用懒加载（仅 React 侧生效）                                                                                                                                                                                              |
| `routeConfig`   | `boolean \| string`              | `false`                        | 开启页面内联配置：`true` 使用默认导出名 `routeConfig`，字符串使用自定义名，`false` / 未设置关闭。见[内联页面配置](/guide/pages)                                                                                                |
| `migrateConfig` | `boolean \| 'dry-run' \| object` | `false`                        | 开启后自动把配对页面的 `*.config.*` 搬进页面的 `routeConfig` 导出并删除旧文件；同时把旧布局名 `__layout__` 与根 `__root__` 重命名为 `+layout`。不能无损内联时跳过并告警。未开启 `routeConfig` 时只做布局改名，独立配置保持原样 |
| `configPattern` | `string`                         | `/**/*.config.{js,ts,jsx,tsx}` | 页面配置文件模式；也是 `migrateConfig` 未单独指定 `configPattern` 时的默认扫描模式                                                                                                                                             |
| `log`           | `false \| 'tree' \| 'json'`      | `false`                        | 控制台输出路由预览。**已废弃**——推荐改用 `preset: log.tree` / `log.json`（仅在路由结构变化时输出）                                                                                                                             |
| `injectTypes`   | `boolean`                        | `true`                         | 是否自动向 `vite-env.d.ts` 注入虚拟模块类型引用；设为 `false` 则完全不改动你的源码文件                                                                                                                                         |
| `typesDir`      | `string`                         | `undefined`（自动探测）        | 类型文件目录（相对项目根）：`vite-env.d.ts` 与 `onoxm-auto-router.d.ts` 都写在这里。显式配置优先；未配置时从 `pagesDir` 逐级向上查找最近的 `vite-env.d.ts`，找不到则回退 `src/`，无 `src/` 时落项目根。不得越出项目根          |
| `preset`        | `Preset \| Preset[]`             | `undefined`                    | 用生成的路由元信息产出文件，见 [preset 元信息输出](/reference/preset)                                                                                                                                                          |

## 框架入口

三个入口导出的是同一个插件，区别只在默认框架：

```ts
import autoRouter from '@onoxm/vite-plugin-auto-router/react' // 等同于 framework: 'react'
import autoRouter from '@onoxm/vite-plugin-auto-router/vue' // 等同于 framework: 'vue'
import autoRouter from '@onoxm/vite-plugin-auto-router' // 需要显式传 framework
```

## `log`（已废弃）

`log` 只负责是否在控制台输出路由预览：

- `false`（默认）：不输出；
- `'tree'`：输出可读的路由树形结构、组件列表、配置导入及目标文件路径；
- `'json'`：输出格式化（2 空格缩进）的 JSON，控制台可直接阅读，也可被工具解析或管道传输。

```ts
autoRouter({ log: 'tree' })
autoRouter({ log: 'json' })
```

::: warning 用 preset 替代
推荐改用内置日志预设 `preset: log.tree` / `log.json`：输出内容完全一致，但只在路由结构变化时打印，纯组件内容编辑不会反复刷屏。

```ts
import { log } from '@onoxm/vite-plugin-auto-router/log'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [onoAutoRouter({ preset: log.tree })]
})
```

旧 `log` 选项保持「每次生成都打印」的行为不变，仅标记为废弃。同时传 `log` 与日志标记、或重复传两个日志标记时会直接报错。
:::

## `preset`

`preset` 把生成的路由元信息变成你自己拥有的文件——路由清单、导航数据、类型声明等。传入数组时按顺序执行，**空数组等价于不传**，不产生任何执行器。

```ts
import type { PresetContext } from '@onoxm/vite-plugin-auto-router/preset'

const routeManifest = ({ routes }: PresetContext) => ({
  files: [
    {
      path: 'src/config/routes.json',
      content: JSON.stringify(routes, null, 2)
    }
  ]
})

export default defineConfig({
  plugins: [autoRouter({ preset: routeManifest })]
})
```

完整契约见 [preset 元信息输出](/reference/preset)。

## `routeConfig`

开启后，页面文件可以直接导出路由配置，无需同目录的 `*.config.*`：

```ts
autoRouter({ routeConfig: true })
```

- `true`：查找默认导出名 `routeConfig`；
- 字符串：查找该名字（必须是合法 JS 标识符，不能是 `default` 或保留字）；
- `false` / 未设置：关闭，页面文件不参与配置提取，生成结果与没有该功能时逐字节一致。

配置也可以放在独立模块里，由页面 `import` 后导出，见[独立配置模块](/guide/pages#独立配置模块)。

写法、引用规则与字段校验见[内联页面配置](/guide/pages)。

## `migrateConfig`

类型：`boolean | 'dry-run' | { configPattern?: string; dryRun?: boolean }`

开启后，插件会在每次生成前把 `*.config.*` 自动迁移为配对页面的内联 `routeConfig`，并删除旧配置文件：

```ts
autoRouter({ routeConfig: true, migrateConfig: true })
```

只想预览改动、不落盘时使用 dry-run：

```ts
autoRouter({ routeConfig: true, migrateConfig: 'dry-run' })
```

dry-run 会在日志里输出 `[dry-run]` 计划列表，但**不写页面、不删除配置文件**，路线仍按原配置生成。正式执行一次 `migrateConfig: true` 即可完成迁移。

对象形态可以单独指定迁移扫描的 glob，并显式设置 dry-run：

```ts
autoRouter({
  routeConfig: true,
  migrateConfig: {
    configPattern: '/**/*.config.{js,ts,jsx,tsx}',
    dryRun: false
  }
})
```

- `configPattern` 不传时沿用插件的 `configPattern`；
- `dryRun: true` 等价于 `'dry-run'`；
- `true` / `'dry-run'` 是对象形态的简写。独立 `configPattern` 让迁移功能在 1.0 移除 `*.config.*` 扫描后仍可继续使用。

迁移还会把旧布局文件名 `__layout__.*` 以及 pages 根目录的 `__root__.*` 一并重命名为 `+layout.*`（布局组件与配对配置一起改；`keepRoot: true` 时跳过 `__root__`），因此升级到 0.13 后可以一次完成两项迁移。`dry-run` 下改名同样只预览、不落盘；若目标文件 `+layout.*` 已存在则直接报错，避免同一目录出现两个布局。

单独使用 `migrateConfig`（不开启 `routeConfig`）不会报错，此时只做布局改名，`*.config.*` 保持原样并给出提示：

```ts
// 只把 __layout__.* / 根 __root__.* 改成 +layout.*
autoRouter({ migrateConfig: true })
```

也可以通过 CLI 开关启用。Vite 会拒绝未知选项，需要把开关放在 `--` 之后：

```bash
vite build -- --dry-run
vite dev -- --dry-run
```

- 仅对能**无损内联**的文件生效：默认导出必须是对象字面量 / `defineConfig({...})` / 返回对象的函数，文件里除 import 与默认导出外不能有其他顶层语句，且不能引用本文件顶层定义；
- 迁移会复制配置文件的 import 到页面（已存在则去重），把配置对象写成 `export const routeConfig = ...`；`defineConfig(...)` 包裹一定会被解包移除，若它来自虚拟模块还会写成 `import type { RouteConfig }` + `export const routeConfig: RouteConfig = ...`；
- 配置支持默认导出，也支持具名导出 `export const routeConfig = ...`；
- 不能无损内联时**跳过并告警**，原配置文件保持不动，生成结果仍按独立配置处理；
- 迁移完成后输出进度摘要（每个被改写的配置文件 → 页面）；
- 内联 `*.config.*` 需要同时开启 `routeConfig`；未开启时迁移只重命名布局文件，独立配置保持原样；
- dev 与 build 都会写盘。

迁移后的产物与手写内联配置完全等价，生成的路由代码不变。

## `typesDir`

类型目录同时决定两件事：`vite-env.d.ts` 的注入位置，以及增强包 `onoxm-auto-router.d.ts` 的生成位置。

解析顺序：

1. **显式 `typesDir` 优先**：配置了就只用这个目录，不再探测；越出项目根会直接报错。
2. 未配置时从 `pagesDir` 逐级向上查找最近的 `vite-env.d.ts`（例如 `src/renderer/pages` 会先命中 `src/renderer/vite-env.d.ts`）。
3. 向上找不到再回退 `src/vite-env.d.ts`、根目录 `vite-env.d.ts`。
4. 都不存在时：有 `src/` 目录则创建 `src/vite-env.d.ts`，否则创建根目录 `vite-env.d.ts`。

注入规则与 `typesDir` 的完整对照见[虚拟模块与类型注入](/reference/virtual-modules#类型注入规则)。
