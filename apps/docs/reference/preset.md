# preset 元信息输出

`preset` 把生成的路由元信息变成你自己拥有的文件——路由清单、导航数据、类型声明等。路由代码本身仍由虚拟模块提供，**只有 `preset` 返回的内容会写入磁盘**。

::: tip JS 项目
没有 `tsconfig.json` 的项目无法消费类型声明，因此 `preset` 产出的 `.d.ts` / `.d.mts` / `.d.cts` 会被跳过，`references` 也不会注入；JSON、TS 源码等普通产物照常生成。
:::

## 基本用法

```ts
import type { PresetContext } from '@onoxm/vite-plugin-auto-router/preset'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'
import { defineConfig } from 'vite'

const routeManifest = ({ routes }: PresetContext) => ({
  files: [
    {
      path: 'src/config/routes.json',
      content: JSON.stringify(routes, null, 2)
    }
  ]
})

export default defineConfig({
  plugins: [onoAutoRouter({ preset: routeManifest })]
})
```

## `PresetContext`

| 字段          | 类型               | 说明                                                                                                                                                              |
| ------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `framework`   | `'react' \| 'vue'` | 当前框架                                                                                                                                                          |
| `projectRoot` | `string`           | Vite 根目录（绝对路径）                                                                                                                                           |
| `pagesDir`    | `string`           | 页面目录（相对 `projectRoot`）                                                                                                                                    |
| `typesDir`    | `string`           | 类型文件目录（相对项目根）：取插件选项 `typesDir`（显式配置优先），未配置时为自动探测到的 `vite-env.d.ts` 所在目录，项目根为空串。写在这里的 `.d.ts` 无需额外引用 |
| `routesFile`  | `string`           | 虚拟模块 id（`virtual:onoxm-auto-router/{react\|vue}`）                                                                                                           |
| `routes`      | `RouteRecord[]`    | 按路由树前序遍历的扁平列表                                                                                                                                        |
| `meta`        | `RouteMeta`        | 由 `routes` 派生的 `paths` / `patterns` / `names`                                                                                                                 |

每个 `RouteRecord` 描述一条路由：`path`（动态段为 `[id]` 形式）、`name`（默认等于 `path`）、`params`，以及可选的 `index` / `layout` / `notFound`、`componentPath`、`groups`、`layouts`、`parentPath`，还有剔除插件保留字段后的页面 `config`。

## 返回值

| 字段         | 说明                                                                                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `files`      | `{ path, content }[]`，路径相对 `projectRoot`                                                                                                         |
| `references` | 追加到 `vite-env.d.ts` 的 `/// <reference path="..." />` 路径；`injectTypes: false` 时不注入。写进 `typesDir`（`vite-env.d.ts` 同目录）的文件不需要它 |

## 行为约定

- **仅在路由元信息变化时执行**：修改页面组件内容不会触发；新增 / 删除页面、改目录、改分组、改布局、改 `path` / `name` / 页面配置会触发。
- **写盘幂等**：内容一致时不重写文件，避免每次保存都触发 TypeScript / Vite 重新处理。
- **路径必须在 `projectRoot` 内**：多个 preset 输出同一路径时直接报错，不静默覆盖。
- **传数组时按顺序执行**，可组合多个产物生成器；**空数组等价于不传**，不产生任何开销。
- **错误语义**：dev 下记录日志并继续提供服务；`vite build` 下让构建失败。失败的一轮不会记为已处理，下一轮会自动重试。
- 若源码需要 import 生成的文件，请将生成文件纳入版本控制。

## 内置日志预设

`log.tree` / `log.json` 是 `preset` 的特殊条目，等价于旧 `log` 选项的预览输出，但只在路由结构变化时打印：

```ts
import { log } from '@onoxm/vite-plugin-auto-router/log'
import onoAutoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  // 或 preset: log.json
  plugins: [onoAutoRouter({ preset: log.tree })]
})
```

- 输出内容与 `log: 'tree'` / `log: 'json'` 完全一致（tree 带插件名前缀；json 仍为纯 JSON）；
- 与普通 preset 共享同一道元信息指纹闸门：**只有路由结构变化时才打印**；
- 不能与另一个日志标记或 `log` 选项同时配置，冲突时直接报错；
- 只配置日志标记时，不会写出任何文件。

## 增强包的 preset

两个增强包导出的 `preset` 也是普通 preset，直接传给配置项即可：

```ts
import { preset } from '@onoxm/auto-router-preset-react'
import { log } from '@onoxm/vite-plugin-auto-router/log'

export default defineConfig({
  plugins: [onoAutoRouter({ preset: [preset, log.tree] })]
})
```

不要把它当工厂函数调用——`preset` **本身就是**那个函数。详见[类型安全导航](/guide/typed-navigation)。
