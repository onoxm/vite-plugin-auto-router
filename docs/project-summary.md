# ono-auto-router 项目摘要

> 基于仓库当前代码整理；插件包版本 v0.9.3（MIT，作者 onoxm）。

## 项目定位

ono-auto-router 是一个 pnpm workspace monorepo，对外发布的产物是 npm 包 `@onoxm/vite-plugin-auto-router`：一个同时支持 React 与 Vue 的 Vite 自动路由插件。开发者按目录约定放置页面组件，并在旁边放置可选的路由配置文件，插件在 Vite 构建流程中完成扫描、解析与路由表生成；应用代码从虚拟模块 `virtual:onoxm-auto-router/react`（或 `/vue`）导入 `routes`，交给 react-router / vue-router 使用。

仓库共 8 个工作区包，分两个目录组织：`packages/` 放插件本体（plugin）、不接插件的无插件参考实现（react-core / vue-core）与单元测试包（test）；`apps/` 放 4 个接入插件的示例应用（react-test / vue-test / react-js-test / vue-js-test），由 `pnpm-workspace.yaml` 的 `apps/*` + `packages/*` 两个 glob 一并纳入工作区。示例应用既是插件的集成测试环境，也是各接入方式的参考实现。

## 仓库结构

```
ono-auto-router/
├── apps/                # 接入插件的示例应用（独立于 packages 的同级工作区）
│   ├── react-test/      # React + TS，接入插件，virtualModule: true
│   ├── vue-test/        # Vue + TS，接入插件，virtualModule: true
│   ├── react-js-test/   # React + JS，接入插件，默认写盘模式
│   └── vue-js-test/     # Vue + JS，接入插件，默认写盘模式
├── packages/
│   ├── plugin/          # @onoxm/vite-plugin-auto-router（发布到 npm 的插件本体）
│   ├── react-core/      # React + TS，不接插件，应用内 import.meta.glob 实现路由
│   ├── vue-core/        # Vue + TS，不接插件，应用内 import.meta.glob 实现路由
│   └── test/            # @ono-auto-router/test，Vitest 单元测试
├── pnpm-workspace.yaml  # packages: 'apps/*' + 'packages/*'，allowBuilds 禁用 esbuild 构建
└── package.json
```

| 包名                             | 目录                  | 角色                                                      |
| -------------------------------- | --------------------- | --------------------------------------------------------- |
| `@onoxm/vite-plugin-auto-router` | `packages/plugin`     | 插件本体，含 core / parser / utils / vite-plugin 四层源码 |
| `@ono-auto-router/react-core`    | `packages/react-core` | React 运行时参考实现（不依赖插件）                        |
| `@ono-auto-router/vue-core`      | `packages/vue-core`   | Vue 运行时参考实现（不依赖插件）                          |
| `@ono-auto-router/react-test`    | `apps/react-test`     | 插件 + 虚拟模块模式的 React 集成示例                      |
| `@ono-auto-router/vue-test`      | `apps/vue-test`       | 插件 + 虚拟模块模式的 Vue 集成示例                        |
| `@ono-auto-router/react-js-test` | `apps/react-js-test`  | JS 项目 + 写盘模式示例                                    |
| `@ono-auto-router/vue-js-test`   | `apps/vue-js-test`    | JS 项目 + 写盘模式示例                                    |
| `@ono-auto-router/test`          | `packages/test`       | 30 个 Vitest 测试文件，覆盖插件各层                       |

## 核心能力

- 约定式路由：页面目录的层级直接映射路由层级，无需手写路由表
- 动态路由：`[id]` 文件名自动转换为 `:id` 路径参数
- 特殊页面：`home` 映射为 `/`，`__root__` 作为包裹所有路由的根容器，`404` / `notfound` 映射为通配路由
- 页面级配置：配置文件 `export default` 一个对象，字段继承自 React Router `RouteObject` 或 Vue Router `RouteRecordRaw`（移除组件与 children 相关字段），新增 `type: 'single' | 'wrap'` 控制独立路由或父容器，`path` 支持 `[currentPath]` 占位符
- 三种加载模式：同步 `import` + `element`、`React.lazy` + `Suspense`、React Router `lazy`（配置含 `hydrateFallbackElement` / `HydrateFallback` 时自动切换，页面级配置优先于全局 `lazy` 选项）
- 虚拟模块模式：路由代码只在内存中提供，磁盘零残留
- HMR：页面或配置文件变更后自动重建路由，通过 Vite `moduleGraph.invalidateModule` 触发前端更新
- 调试输出：`log: 'tree'`（可读路由树）与 `log: 'json'`（格式化 JSON，2 空格缩进），与写盘行为解耦

页面判定规则因框架而异：React 以页面目录中的默认导出为页面组件；Vue 以 views 目录的直接子 `.vue` 文件或嵌套目录中的 `index.vue` 为页面组件。

## 插件架构

`packages/plugin/src` 分四层：

| 层             | 职责                                                                                                                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `vite-plugin/` | 插件生命周期接入：`configResolved` 解析参数、`buildStart` 首次生成、`resolveId` / `load` 提供虚拟模块、`configureServer` 注册 watcher、`handleHotUpdate` 调度重建；`ensure-virtual-types.ts` 负责类型声明注入，`hmr-controller.ts` 负责 HMR 调度 |
| `core/`        | 生成管线：扫描、路由构建、树挂载、路径变换、模板渲染、缓存                                                                                                                                                                                       |
| `parser/`      | 手写配置文件解析器：不依赖 AST 工具，不执行用户代码                                                                                                                                                                                              |
| `utils/`       | 基础设施：文件缓存、LRU、路径归一化、函数压缩、日志                                                                                                                                                                                              |

生成管线依次经过五个阶段（`generator.ts` 编排）：

```
扫描页面与配置文件（scanner.ts，glob 组件 + 配置）
        │
        ▼
构建扁平路由数组（routes-builder.ts：createBaseRoutes）
        │
        ▼
路径后处理（route-transforms.ts：[currentPath] 替换、清理 isRoot、移除空 children）
        │
        ▼
路由树构建（route-tree.ts：按父子关系挂入 children，分流 root / home / 404）
        │
        ▼
模板渲染（templates.ts + template-formatter.ts，框架适配由 framework-adapters.ts 注入）
        │
        ▼
输出：虚拟模块回调（onCodeGenerated）或写入磁盘
```

几个值得注意的设计：

- 解析器（`parser/`）通过手写 tokenizer + 递归下降解析提取 `export default` 后的对象字面量，支持函数属性、嵌套对象、JSX 元素与 `defineConfig` 包装，运行时零 AST 依赖；配置文件中的 import 会被收集、去重后注入生成的路由代码
- 路由缓存（`routes-cache.ts`）按项目根目录隔离，基于 `LruMap` 淘汰，保存组件路由、组件名、配置 import、顶层函数定义与文件修改时间，HMR 增量重建时复用未变更部分
- `minify-function.ts` 将配置中的函数源码压缩为箭头函数形式，配合 `CodeFragment` 机制在序列化流程中保留原始代码片段

## 虚拟模块机制

`virtualModule: true` 时路由代码不落盘，工作方式如下：

- `resolveId` 把 `virtual:onoxm-auto-router/{react|vue}` 映射到内部路径，`load` 返回内存中的生成代码
- `buildStart` 首次生成；文件变更时 `handleHotUpdate` 调度重建并通过 `moduleGraph.invalidateModule` 触发 HMR，不再依赖写盘防抖
- TS 项目会在 `configResolved` 阶段静默向 `vite-env.d.ts` 注入 `/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />`（`src/` 下的文件优先，操作幂等，异常只告警不阻塞启动），让虚拟模块的命名导入通过类型检查
- dev 与 build（含 SSR 构建）均支持，生成代码为纯数据，不依赖浏览器 API
- 页面配置文件同样从虚拟模块导入 `defineConfig`

首次在 TS 项目启用时有一个已知坑：若构建脚本先跑 `tsc` 再跑 `vite build`，第一次构建会因类型声明尚未注入而失败，需要先单独执行一次 `vite dev` 或 `vite build`，并将生成的 `vite-env.d.ts` 提交到版本控制。

## 双框架差异

| 维度             | React                                                      | Vue                                               |
| ---------------- | ---------------------------------------------------------- | ------------------------------------------------- |
| 子路径入口       | `@onoxm/vite-plugin-auto-router/react`                     | `@onoxm/vite-plugin-auto-router/vue`              |
| 默认页面目录     | `./src/pages`                                              | `./src/pages`（示例统一配 `./src/views`）         |
| 页面判定         | 默认导出即页面                                             | 直接子 `.vue` 或嵌套 `index.vue`                  |
| 404 通配路径     | `/*`                                                       | `/:pathMatch(.*)*`                                |
| 配置类型基类     | `RouteObject`（移除 `Component` / `element` / `children`） | `RouteRecordRaw`（移除 `component` / `children`） |
| 懒加载形态       | `React.lazy` + `Suspense`，或 React Router `lazy`          | vue-router 异步 component                         |
| 默认配置文件模式 | `/**/*.config.{js,ts,jsx,tsx}`                             | 同左（示例常配 `**/*.meta.ts`）                   |

## 示例应用矩阵

| 应用          | 技术栈     | 插件接入方式                                                                  | 路由来源                                                                          | 页面配置文件      |
| ------------- | ---------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------- |
| react-core    | React + TS | 不接入                                                                        | 应用内 `import.meta.glob`（`src/router/autoRouter/` 提供 eager 与 lazy 两版实现） | `index.config.ts` |
| vue-core      | Vue + TS   | 不接入                                                                        | 应用内 `import.meta.glob`（`src/router/autoRouter/createRoutes.ts`）              | `index.config.ts` |
| react-test    | React + TS | `virtualModule: true`                                                         | `virtual:onoxm-auto-router/react`                                                 | `.config.ts`      |
| vue-test      | Vue + TS   | `virtualModule: true` + `pagesDir: src/views` + `configPattern: **/*.meta.ts` | `virtual:onoxm-auto-router/vue`                                                   | `.meta.ts`        |
| react-js-test | React + JS | 默认写盘模式                                                                  | 插件生成的 `src/router/autoRouter.jsx`（文件头标注 Auto-generated）               | `.meta.{js,jsx}`  |
| vue-js-test   | Vue + JS   | 默认写盘模式                                                                  | 插件生成的路由文件                                                                | 默认模式          |

react-core 与 vue-core 的价值在于对照：它们用 `import.meta.glob` 手工实现了与插件等价的路由生成，可用于理解插件产出的结构，也验证了"无插件也能达到相同效果"的边界。

## 测试

测试集中在 `packages/test`，Vitest + node 环境，共 30 个测试文件：

| 目录                     | 数量 | 覆盖点                                                                                                  |
| ------------------------ | ---- | ------------------------------------------------------------------------------------------------------- |
| `__tests__/core/`        | 11   | scanner（含缓存）、generator、routes、templates、preview、hydrate-fallback、多配置 import、full-flow 等 |
| `__tests__/parser/`      | 9    | 配置解析流程、lib 配置、import 依赖与函数、异步解析、函数压缩                                           |
| `__tests__/utils/`       | 8    | helpers、path、identifier 提取、分号与尾逗号处理、minify 参考实现、fix109 回归                          |
| `__tests__/vite-plugin/` | 2    | createPlugin 插件实例、ensure-virtual-types 类型注入                                                    |

运行方式：根目录 `pnpm test`（CI 模式）或 `pnpm test:ui`（浏览器界面）。

集成 fixture 取自 `apps/react-test`（页面、配置文件、utils）；生成类测试（如 gen-react-routes）将产物写入临时目录并在用例结束后删除，不会在仓库内残留生成文件。

## 工程化配置

- 构建：`packages/plugin/vite.config.ts` 库模式多入口（`index` / `react` / `vue`），`vite-plugin-dts` 生成类型声明并拷贝 `virtual.d.ts`，terser 压缩（`drop_debugger: true`）。声明产物经 `afterBuild` 后处理：仅保留含 `OnoVitePluginOptionsBase` 声明的文件中的 JSDoc（供 IDE 悬停提示），其余 `.d.ts` 注释全部剥离；JS 产物注释由 terser 的 `format.comments: false` 清除
- 格式化：oxfmt，单引号、无分号、printWidth 80、LF，忽略 dist 与 lockfile；根命令 `pnpm fmt`
- 提交规范：commitlint 扩展 `@commitlint/config-conventional`，配合 commitizen / cz-git 提供中文交互式提交（`pnpm commit`）
- TypeScript：`tsconfig.node.json`（插件与工具链，ES2023 + bundler resolution）、`tsconfig.app.react.json` / `tsconfig.app.vue.json`（两类示例应用，严格模式）
- 根脚本：`dev:react-test` / `dev:vue-test` / `dev:react-js-test` / `dev:vue-js-test` / `dev:react-core` / `dev:vue-core`、`build:lib`、`publish:lib`、`test`、`test:ui`、`fmt`、`commit`

## 当前状态与注意事项

- 所有插件选项在 `packages/plugin/src/vite-plugin/types.ts` 中带英文 JSDoc（含 `@default` 默认值与弃用迁移说明），随发布类型声明一起输出，用户在 IDE 中悬停即可查看；源码内其余注释（中文为主）保持原样，仅在打包产物中清除
- v0.9.3 已引入虚拟模块机制，`routesFile` / `hmr` / `hmrDebounceMs` / `onGenerated` / `virtualModule` 均已标记弃用（统一在 v0.10.0 移除）；`dryRun` 选项已彻底移除，其"仅预览不写盘"的能力由 `log: 'tree' | 'json'` 与 `virtualModule` 取代
- `virtualModule` 选项本身在 README 中标注弃用（计划移除后默认启用虚拟模块），代码默认值目前仍为 `false`
- 页面配置文件只允许 `export default`；包含具名导出的配置文件会被跳过并在控制台告警
- 使用 `hydrateFallbackElement`（JSX 元素）时配置文件扩展名必须是 `.config.tsx` / `.config.jsx`；使用 `HydrateFallback`（组件引用）时可用 `.config.ts` / `.config.js`
