# ono-auto-router 项目摘要

> 基于仓库当前代码整理；插件包版本 **v0.11.1**（MIT，作者 onoxm；版本号随 `0.11.0 → 0.11.1` 的补丁发版一并落地）。
> 口径：本摘要描述**已入库 / 已发布**的状态，**不含未提交的工作区改动**（工作区领先于 HEAD 的改动以 commit 后的版本为准）。

## 项目定位

ono-auto-router 是一个 pnpm workspace monorepo，对外发布的产物是 npm 包 `@onoxm/vite-plugin-auto-router`：一个同时支持 React 与 Vue 的 Vite 自动路由插件。开发者按目录约定放置页面组件，并在旁边放置可选的路由配置文件，插件在 Vite 构建流程中完成扫描、解析与路由表生成；应用代码从虚拟模块 `virtual:onoxm-auto-router/react`（或 `/vue`）导入 `routes`，交给 react-router / vue-router 使用。路由代码只存在于内存中的虚拟模块里，构建全程零写盘。

仓库共 **9 个已入库的工作区包**：`packages/` 下有插件本体（`plugin`）、单元测试包（`test`）、共享 TypeScript 配置（`ts-config`），以及两个为 0.12.x 预置的增强包骨架（`preset-react` / `preset-vue`，版本 0.0.0、已列入 changeset 忽略清单，暂不参与发布）；`apps/` 下有 4 个接入插件的示例应用（`react-test` / `vue-test` / `react-js-test` / `vue-js-test`）。两者由 `pnpm-workspace.yaml` 的 `apps/*` + `packages/*` 两个 glob 一并纳入工作区。示例应用既是插件的集成测试环境，也是各接入方式的参考实现。

## 仓库结构

```
ono-auto-router/
├── apps/                # 接入插件的示例应用（独立于 packages 的同级工作区）
│   ├── react-test/      # React + TS + Tailwind，configPattern 默认 .config.{ts,tsx}
│   ├── vue-test/        # Vue + TS + Tailwind，pagesDir: src/views + configPattern: **/*.meta.ts
│   ├── react-js-test/   # React + JS + Tailwind，configPattern: **/*.meta.{js,jsx}
│   └── vue-js-test/     # Vue + JS + Tailwind，pagesDir: src/views，默认配置模式
├── packages/
│   ├── plugin/          # @onoxm/vite-plugin-auto-router（发布到 npm 的插件本体，含中英双语 README）
│   ├── preset-react/    # @onoxm/auto-router-preset-react（0.12.x 增强包骨架，0.0.0，暂不发布）
│   ├── preset-vue/      # @onoxm/auto-router-preset-vue（同上）
│   ├── test/            # @ono-auto-router/test，Vitest 单元测试
│   └── ts-config/       # @ono-auto-router/ts-config，共享 TypeScript 配置（private，不发布）
├── docs/                # 项目摘要、优化记录与路线图
├── pnpm-workspace.yaml  # packages: 'apps/*' + 'packages/*'，allowBuilds 禁用 esbuild 构建
└── package.json
```

| 包名                              | 目录                    | 角色                                                      |
| --------------------------------- | ----------------------- | --------------------------------------------------------- |
| `@onoxm/vite-plugin-auto-router`  | `packages/plugin`       | 插件本体，含 core / parser / utils / vite-plugin 四层源码 |
| `@onoxm/auto-router-preset-react` | `packages/preset-react` | 0.12.x 增强包骨架（0.0.0，已列入 changeset 忽略清单）     |
| `@onoxm/auto-router-preset-vue`   | `packages/preset-vue`   | 0.12.x 增强包骨架（同上）                                 |
| `@ono-auto-router/test`           | `packages/test`         | 47 个 Vitest 测试文件，覆盖插件各层                       |
| `@ono-auto-router/ts-config`      | `packages/ts-config`    | 共享 TypeScript 配置（private，不发布）                   |
| `@ono-auto-router/react-test`     | `apps/react-test`       | React + TS 集成示例                                       |
| `@ono-auto-router/vue-test`       | `apps/vue-test`         | Vue + TS 集成示例（views 目录 + meta 配置）               |
| `@ono-auto-router/react-js-test`  | `apps/react-js-test`    | JS 项目集成示例（meta 配置）                              |
| `@ono-auto-router/vue-js-test`    | `apps/vue-js-test`      | JS 项目集成示例（默认配置模式）                           |

### 目录命名约定（2026-10-03 定）

`packages/<角色>`：主产物用承载职责的词（`plugin` = Vite 插件 + 生成器），可选增强件按 `preset-<框架>` 命名（规划中，见 `docs/roadmap.md` 的 0.12.x）。

曾考虑把主包目录改成 `router`，以便与后续的可选增强包同级，**核实后不改** —— ① 发布链路对目录名**零依赖**（包名、`exports`、根 scripts、husky、`.changeset`、`pnpm-workspace.yaml` 的 `packages/*`、`apps/*` 全部按包名工作），改名不影响功能与发布；② 成本集中在 `packages/test` 的 **45 个测试文件、94 处相对 `import`**（2026-10-20 语句级复核；文件数即「要逐个改写的文件」数，故这一项才是决策依据）与 `lint-staged.config.mjs` 的 glob（后者漏改是**静默**失效）；③ 消费者看不到目录名，而 `plugin` 已是自洽的角色命名。定案记录见 `docs/roadmap.md` 的「0.12.x 动工现状与待办」。

## 核心能力

- 约定式路由：页面目录的层级直接映射路由层级，无需手写路由表
- 动态路由：`[id]` 文件名自动转换为 `:id` 路径参数
- 路由分组 `(group)`：目录名用括号包裹后**仅用于组织文件，不占 URL 段** —— `order/(detail)/x` 与 `order/x` 得到**完全一致**的最终路径与树形；可嵌套、可出现在任意层级。重复路径检测对分组透明（`(a)/x` 与 `(b)/x` 都解析为 `/x`，按既有规则报重复路径错误）。分组内**不能**放 `404` / `notfound`（会与顶层 404 撞路径，插件直接报错并定位到文件与分组名）
- 目录级布局 `__layout__`：目录里放一个 `__layout__.tsx`（Vue 为 `__layout__.vue`）即把该目录变成布局容器，外壳与页面拆成两个文件。URL 段**继承所在目录**（`user/__layout__` → `/user`），分组目录下则不占段（React 生成无 `path` 的 pathless layout route，Vue 生成 `path: ''` 的容器；分组布局可用配置里的 `path: '/user'` 显式指定 URL 段）。与 `type: 'wrap'` 的关键区别是**保留 index 层**：布局组件与 `__layout__.config.*` 的子树级字段落在容器节点，页面自身配置照常落在 index 子路由
- 特殊页面：`home` 映射为 `/`，`404` / `notfound` 映射为通配路由；pages 根目录的 `__layout__` 作为**根容器**包裹所有路由，此时 404 嵌套为根路由的最后一个子路由（404 页因此复用根布局），其余情况（根目录无 `__layout__`）独立位于路由表顶层、不嵌套于任何父路由。旧写法 `__root__` 已被根 `__layout__` 接替并标注 `@deprecated`（与根 `__layout__` 并存会报错；`keepRoot: true` 时保留为普通路由、不冲突），移除计划在 0.12.0 之后
- 页面级配置：页面配置文件 `export default` 一个对象，字段继承自 React Router `RouteObject` 或 Vue Router `RouteRecordRaw`（移除组件与 children 相关字段）；`type: 'single' | 'wrap'` 控制独立路由或父容器（`wrap` 自 0.11.0 起标注 `@deprecated`，0.11.x–0.12.x **行为完全不变**、不告警，仅在类型与 README 中标注不推荐用于新代码并附迁移对照表，移除计划在 0.12.0 之后）；`path` 支持 `[currentPath]` 占位符。布局配置同名配对（`__layout__.config.*` ↔ `__layout__.tsx`）自动生效，但不能出现 `type` 字段（要不要外壳已由 `__layout__.tsx` 是否存在决定）；分组目录的布局配置不能写 `[currentPath]`（无目录名派生的 path）。`asIndex: true` 把**叶子**页面下推为其自身 path 下的 index 子路由（产物形状按各框架原生规则：React `{ index: true }`、Vue `{ path: '' }`），只对叶子页面有意义；写在布局配置里、或与 `type: 'wrap'` 并存都会报错。React 的 `PageConfig` 不再接受 `index` 字段（`index` 是 react-router 的产物字段，不是配置入口，写它曾是绕过拆分的野路子）
- 三种加载模式：同步 `import` + `element`、`React.lazy` + `Suspense`、React Router `lazy`（配置含 `hydrateFallbackElement` / `HydrateFallback` 时自动切换，页面级配置优先于全局 `lazy` 选项）
- 虚拟模块输出：路由代码只通过 `virtual:onoxm-auto-router/{react|vue}` 在内存中提供，磁盘零残留（v0.10.0 起唯一模式，无开关）
- HMR：基于 Vite `hotUpdate` 钩子（覆盖文件新增/修改/删除三类事件），页面或配置变更后防抖增量重建；仅路由表实际变化时才重载虚拟模块，组件内容编辑保留框架原生 Fast Refresh
- 调试输出：`log: 'tree'`（可读路由树，分组节点追加 `[group: a/b]`、布局容器追加 `[layout]` 标注）与 `log: 'json'`（格式化 JSON，2 空格缩进，分组与布局分别以 `group` / `layout` 字段体现）

新增校验（0.11.0）：同一目录出现多个布局文件（如 `__layout__.tsx` 与 `__layout__.vue` 并存）报错；布局配置出现 `type` 报错；分组目录的布局配置出现 `[currentPath]` 报错；布局配置出现 `asIndex` 报错；`asIndex` 与 `type: 'wrap'` 并存在同一页面配置里报错。

新增校验（0.11.1）：配置文件里写 `path: ''` 报错并点名文件（页面配置与 `__layout__.config.*` 一视同仁）—— 此前是**静默无效**的配置：`path` 的三处消费点（`createBaseRoutes` / `buildLayoutContainer` / `replacePaths`）都只在真值时生效，空串既不报错也不改产物。报错文案按文件种类给出口（页面配置指向 `asIndex: true` 或删掉配置文件，布局配置指向字面量段如 `path: '/user'`）。

页面判定规则因框架而异：React 以页面目录中的默认导出为页面组件；Vue 以 views 目录的直接子 `.vue` 文件或嵌套目录中的 `index.vue` 为页面组件。布局文件与页面**走同一套判定**参与扫描，但不生成自己的路由条目，而是转为所在目录（及更深目录）的容器节点——布局组件沿用与页面同一套占位 key 机制，因此照常进入 import / component 生成范围。

分组归属与布局链（`groupChain` / `layoutChain` / `isLayout`）都是**内部元数据**，供织容器与预览使用，产物阶段会被 `route-transforms.ts` 的 `stripInternalFields` 剥离，**不会**写进生成的 `routes` 数组对象字面量。

## 插件架构

`packages/plugin/src` 分四层：

| 层             | 职责                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vite-plugin/` | 插件生命周期接入：`configResolved` 解析参数并注入类型声明、`buildStart` 首次生成、`resolveId` / `load` 提供虚拟模块、`configureServer` 捕获 dev server（不返回 post hook，见下文注意事项）、`hotUpdate` 钩子调度重建（覆盖 create/update/delete，不拦截默认 HMR）；`ensure-virtual-types.ts` 负责类型声明注入，`hmr-controller.ts` 负责 HMR 调度（文件过滤、防抖、重入保护）                                                                                                                                                                                                                                                                                                       |
| `core/`        | 生成管线：入口参数校验（`generate-routes-file.ts`）、主编排（`generator.ts`）、扫描（`scanner.ts`）、扁平路由构建（`routes-builder.ts`，含布局容器织入 `wrapGroupLayouts`）、路径工具（`route-paths.ts`，含 `isLayoutPath` / `isLayoutFileName` 与布局段剥离）、路径变换（`route-transforms.ts`，含分组段剥离与内部字段剥离）、路由树构建（`route-tree.ts`，带配置的节点只在确有子路由时才拆出 index 子路由）、路由树序列化（`route-snapshot.ts`，tree / json 预览的唯一实现点）、路由缓存（`routes-cache.ts`）、模板与格式化（`templates.ts` / `template-formatter.ts`）、框架适配（`framework-adapters.ts`）、预览输出（`preview.ts`，只做渲染，序列化改引 `route-snapshot.ts`） |
| `parser/`      | 手写配置文件解析器：`top-level-scanner.ts`（顶层 import/export/变量扫描）、`config-parser.ts`（default export 定位与求值）、`object-parser.ts`（递归下降解析对象/数组/函数/JSX）、`tokenizer.ts`（字符级读取工具）。不依赖 AST 工具，不执行用户代码                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `utils/`       | 基础设施：文件缓存与多组 glob（`files.ts`）、组件命名与工具（`helpers.ts`）、日志（`logger.ts`）、LRU 缓存（`lru-map.ts`）、函数压缩（`minify-function.ts`）、路径归一化（`path.ts`）、带状态扫描（`scan-state.ts`）、字符串扫描（`string-scanner.ts`）、代码片段序列化（`code-fragment.ts`）、默认常量（`constants.ts`）                                                                                                                                                                                                                                                                                                                                                          |

生成管线（`generate-routes-file.ts` 校验参数后交给 `generator.ts` 编排）依次经过：

```
扫描页面与配置文件（scanner.ts，单次目录遍历同时收集组件与配置，缓存增量复用）
        │
        ▼
构建扁平路由数组（routes-builder.ts：createBaseRoutes，标记 isRoot，并把同目录及更深目录的
           布局归拢到路由的 layoutChain；此阶段同时剥离分组段、括号转冒号）
        │
        ▼
织入布局容器（routes-builder.ts：wrapGroupLayouts 按 layoutChain 合成容器节点并标记 isLayout，
           同目录 index 页面并入容器；分组目录的容器为 pathless / path:''）
        │
        ▼
路由树构建（routes-builder.ts：formatRoutes → route-tree.ts 按 path 前缀挂入 children，分流 root /
           home / 404；带配置的节点只在确有子路由、或配置写了 asIndex 时才拆出 index 子路由
           （形状由 adapter 给出：React 无 path、Vue 为 path:''），叶子页面配置留在节点自身；
           404 作为根容器（根 __layout__，旧写法 __root__）的末位子路由嵌套（根容器未生效时独立于
           路由表顶层，不嵌套于任何父路由），route-transforms.ts 清理 isRoot、移除空 children）
        │
        ▼
路径后处理（route-transforms.ts：replacePaths 替换 [currentPath] 占位符——布局节点改名落在容器
           自身、不下推给子路由；generator.ts：applyRouterLazyMode 将 hydrate fallback 路由切换为
           React Router lazy）
        │
        ▼
模板渲染（templates.ts + template-formatter.ts，框架适配由 framework-adapters.ts 注入；
         preview.ts 按 log 选项输出 tree / json 预览，两者消费同一份 route-snapshot.ts 快照；
         预览在剥离内部字段之前跑，因为分组归属与布局节点本身就是调试信息的一部分）
        │
        ▼
剥离内部字段（route-transforms.ts：stripInternalFields 移除 groupChain / layoutChain / isLayout，
           它们不是路由契约，不能进入生成代码）
        │
        ▼
输出：generateRoutes / generateRoutesTemplate 回传 GenerateRoutesOutput（code + routes / config /
     缓存 Map）→ 虚拟模块 load（不写盘）；createPlugin 仍经 onCodeGenerated(code) 触发重载
```

几个值得注意的设计：

- 解析器（`parser/`）通过手写 tokenizer + 递归下降解析提取 `export default` 后的对象字面量，支持函数属性、嵌套对象、数组、JSX 元素与 `defineConfig` 包装（含 `export default <varName>` 与 `export { x as default }` 间接引用），运行时零 AST 依赖；配置文件中的 import 会被收集、去重后注入生成的路由代码
- 路由缓存（`routes-cache.ts`）按项目根目录隔离，基于 `LruMap` 淘汰（上限 10 个项目），保存组件路由、组件名、配置 import（含归属索引）、顶层函数定义、文件内容缓存与文件修改时间，HMR 增量重建时复用未变更部分；另有文件内容缓存（上限 100）与占位符正则缓存（上限 50）
- `minify-function.ts` 将配置中的函数源码压缩为箭头函数形式（含 ASI 分号补全与泛型消歧义），配合 `CodeFragment` 机制在序列化流程中保留原始代码片段

## 虚拟模块机制

v0.10.0 起虚拟模块是唯一的输出模式（`virtualModule` 等开关选项已移除），工作方式如下：

- `resolveId` 把 `virtual:onoxm-auto-router/{react|vue}` 映射到内部路径（如 `src/router/autoRouter.tsx`，该路径同时是生成代码中相对 import 的基准），`load` 返回内存中的生成代码
- `buildStart` 首次生成；文件变更通过 Vite `hotUpdate` 钩子调度重建（`type` 为 `create` / `update` / `delete` 三类事件全覆盖，页面文件新增/删除因此对插件可见）：100ms 防抖（内部固定值 `HMR_DEBOUNCE_MS`，不作为用户选项暴露）→ 失效对应文件内容缓存 → 增量重生成 → 仅当生成代码与上一轮不同时才通过 `devServer.reloadModule` 重载虚拟模块；生成期间的再次变更会被排队，待当前生成结束后合并处理
- 增量删除处理：文件从磁盘消失后，扫描器会从缓存移除其路由条目与组件名；配置文件删除/重解析时，通过 import 归属索引（`configImportOwners`，记录每个 import 被哪些配置文件引用）清理不再被任何文件引用的 import 条目，仍被其他配置文件引用的 import 保留
- `configureServer` 只捕获 dev server 引用，**不返回任何函数**：Vite 会在中间件安装完成后立即调用 `configureServer` 返回的 post hook（其设计用途是注册自定义中间件，而非 server 关闭清理），若在其中置空 `devServer` 或执行清理，启动后 HMR 将完全失效（曾因此引发 `devServer` 始终为 null、虚拟模块永不重载的 bug）
- 组件内容编辑通常不改变路由表（生成代码逐字节相同），此时 `hotUpdate` 不返回过滤结果、不拦截 Vite 默认 HMR 流程，React/Vue 组件的 Fast Refresh 正常生效、不触发整页刷新；注意 `server.hmr: false` 时 Vite 不派发 `hotUpdate`，dev 期间路由变更需重启 dev server
- TS 项目会在 `configResolved` 阶段向 `vite-env.d.ts` 注入 `/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />`（显式 `typesDir` 优先；未配置时从 `pagesDir` 向上查找最近的 `vite-env.d.ts`，再回退 `src/`/根目录；均不存在时有 `src/` 则创建 `src/vite-env.d.ts`，否则创建根目录 `vite-env.d.ts`。操作幂等，注入异常只告警不阻塞启动），让虚拟模块的命名导入通过类型检查。同一份目录解析结果也决定 `onoxm-auto-router.d.ts` 的生成位置
- JS 项目（无 `tsconfig.json`）无法消费类型声明：preset 产出的 `.d.ts` / `.d.mts` / `.d.cts` 会被过滤，`references` 不注入；JSON、源码等普通产物照常写盘
- dev 与 build 均支持，生成代码为纯数据，不依赖浏览器 API
- 页面配置文件同样从虚拟模块导入 `defineConfig`

首次在 TS 项目启用时有一个已知坑：若构建脚本先跑 `tsc` 再跑 `vite build`，第一次构建会因类型声明尚未注入而失败，需要先单独执行一次 `vite dev` 或 `vite build`，并将生成的 `vite-env.d.ts` 提交到版本控制。

## 插件选项

`OnoVitePluginOptionsBase`（`packages/plugin/src/vite-plugin/types.ts`）共 **9** 项，全部带英文 JSDoc（含 `@default` 默认值），随发布类型声明一起输出：

| 选项            | 类型                        | 默认值                         | 说明                                                                                                                                                                                                                 |
| --------------- | --------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pagesDir`      | `string`                    | `'./src/pages'`                | 页面目录（相对项目根）                                                                                                                                                                                               |
| `keepHome`      | `boolean`                   | `false`                        | 保留 `home` 字面路径而不映射为 `/`                                                                                                                                                                                   |
| `keepRoot`      | `boolean`                   | `false`                        | 保留 `__root__` 字面路径而不作为根容器（`__root__` 已 `@deprecated`，新代码改用根目录 `__layout__`）                                                                                                                 |
| `lazy`          | `boolean`                   | `true`                         | 懒加载（React.lazy + Suspense / Vue 异步组件）                                                                                                                                                                       |
| `configPattern` | `string`                    | `/**/*.config.{js,ts,jsx,tsx}` | 配置文件 glob（相对 pagesDir）                                                                                                                                                                                       |
| `log`           | `false \| 'tree' \| 'json'` | `false`                        | 控制台路由预览输出                                                                                                                                                                                                   |
| `injectTypes`   | `boolean`                   | `true`                         | 自动向 `vite-env.d.ts` 注入虚拟模块类型引用；设为 `false` 可让插件完全不改写源码树                                                                                                                                   |
| `typesDir`      | `string`                    | `undefined`（自动探测）        | 类型文件目录（相对项目根）：显式配置优先，未配置时从 `pagesDir` 向上探测 `vite-env.d.ts` 所在目录，均不存在时按有无 `src/` 落到 `src/` 或项目根；同时决定 `vite-env.d.ts` 注入与 `onoxm-auto-router.d.ts` 的生成位置 |

## 双框架差异

| 维度         | React                                                               | Vue                                               |
| ------------ | ------------------------------------------------------------------- | ------------------------------------------------- |
| 子路径入口   | `@onoxm/vite-plugin-auto-router/react`                              | `@onoxm/vite-plugin-auto-router/vue`              |
| 默认页面目录 | `./src/pages`                                                       | `./src/pages`（示例统一配 `./src/views`）         |
| 页面判定     | 默认导出即页面                                                      | 直接子 `.vue` 或嵌套 `index.vue`                  |
| 404 通配路径 | `/*`                                                                | `/:pathMatch(.*)*`                                |
| 配置类型基类 | `RouteObject`（移除 `Component` / `element` / `children` / `lazy`） | `RouteRecordRaw`（移除 `component` / `children`） |
| 懒加载形态   | `React.lazy` + `Suspense`，或 React Router `lazy`                   | vue-router 异步 component                         |
| 组件字段     | `element`（`<Comp />` 占位符）                                      | `component`（组件引用占位符）                     |
| 无段布局形态 | 无 `path` 的 pathless layout route                                  | `path: ''` 的容器（靠空 path 默认子路由精确匹配） |

## 示例应用矩阵

全部 4 个示例应用统一从虚拟模块导入路由，差异只在插件选项与语言：

| 应用          | 技术栈     | 插件选项                                                                    | 路由来源                          | 页面配置文件       |
| ------------- | ---------- | --------------------------------------------------------------------------- | --------------------------------- | ------------------ |
| react-test    | React + TS | `lazy: false`                                                               | `virtual:onoxm-auto-router/react` | `.config.{ts,tsx}` |
| vue-test      | Vue + TS   | `pagesDir: './src/views'` + `lazy: false` + `configPattern: '**/*.meta.ts'` | `virtual:onoxm-auto-router/vue`   | `.meta.ts`         |
| react-js-test | React + JS | `lazy: false` + `configPattern: '**/*.meta.{js,jsx}'`                       | `virtual:onoxm-auto-router/react` | `.meta.{js,jsx}`   |
| vue-js-test   | Vue + JS   | `pagesDir: 'src/views'` + `lazy: false`                                     | `virtual:onoxm-auto-router/vue`   | 默认模式           |

各应用均使用 Tailwind CSS 4（`@tailwindcss/vite`），Vue 应用额外启用 `vite-plugin-vue-setup-extend`；路由入口统一为 `src/router/index.{ts,js}`（`createBrowserRouter` / `createRouter` + 虚拟模块 `routes`）。

## 测试

测试集中在 `packages/test`，Vitest + node 环境，共 47 个测试文件，通过相对路径直接导入 `packages/plugin/src` 源码：

| 目录                     | 数量 | 覆盖点                                                                                                                                                                                                                                                                                    |
| ------------------------ | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `__tests__/core/`        | 17   | scanner（含缓存）、generator、routes（含生成产物形态与「带组件且有子节点的节点必含 index 子路由」的建树阶段不变式）、templates、preview（tree / json 同源序列化快照）、hydrate-fallback、多配置 import、相对说明符、顶层定义重命名、模板正则缓存、源码级单源契约、full-flow 等            |
| `__tests__/parser/`      | 10   | 配置解析流程、lib 配置、import 依赖与函数、异步解析、函数压缩、顶层扫描                                                                                                                                                                                                                   |
| `__tests__/utils/`       | 14   | helpers、path（含 stripDirPrefix / replaceBasename 与「路径处理不得子串替换」的扫源码契约）、identifier 提取、标识符字符集（含「字符集只有一处实现」的扫源码契约）、分号与尾逗号处理、files（globMulti 出口排序与忽略目录提示）、minify 参考实现、scan-state、logger、LruMap、fix109 回归 |
| `__tests__/vite-plugin/` | 5    | ensure-virtual-types 类型注入、虚拟模块自引用解析、多入口契约、HMR 调度（`hmr-controller` 直接导入真源码，用假定时器覆盖准入条件、扩展名差异、忽略规则、防抖边界与重入保护）、启动阶段（build 下生成失败中止构建、serve 下仅记日志、injectTypes 开关）                                    |
| `__tests__/scripts/`     | 1    | 构建产物后处理（`scripts/dts-postprocess.ts`）：注释剥离、正则字面量边界、`virtual.d.ts` 拷贝                                                                                                                                                                                             |

运行方式：根目录 `pnpm test`（CI 模式）或 `pnpm test:ui`（浏览器界面）。

集成 fixture 取自 `apps/react-test`（页面、配置文件、utils）；生成类测试（如 gen-react-routes）将产物写入临时目录并在用例结束后删除，不会在仓库内残留生成文件。

## 工程化配置

- 构建：`packages/plugin/vite.config.ts` 库模式多入口（`index` / `react` / `vue`，ES 单格式），外部化 vite / node: / react-router / vue-router；`vite-plugin-dts` 生成类型声明并在 `afterBuild` 调用 `scripts/dts-postprocess.ts` 做产物后处理（拷贝 `virtual.d.ts` + 注释剥离）；terser 压缩（`drop_debugger: true`，`format.comments: false`）；输出目录由 Vite lib 模式默认的 `emptyOutDir` 清空，构建脚本无 `rimraf` 前置命令。声明产物经后处理：仅保留含 `OnoVitePluginOptionsBase` 声明的文件中的 JSDoc（供 IDE 悬停提示），其余 `.d.ts` 注释全部剥离
- 工具链版本：Vite 8、React 19 / React Router 7、Vue 3.5 / Vue Router 4、TypeScript 6、pnpm 12.11.2（仓库未 pin `packageManager`，以实际安装版本为准）
- 格式化：oxfmt，单引号、无分号、printWidth 80、LF，忽略 dist 与 lockfile；根命令 `pnpm fmt`
- 提交规范：commitlint 扩展 `@commitlint/config-conventional`，配合 commitizen / cz-git 提供中文交互式提交（`pnpm commit`）
- TypeScript：`tsconfig.node.json`（插件与工具链，ES2023 + bundler resolution）、`tsconfig.app.react.json` / `tsconfig.app.vue.json`（两类示例应用，严格模式）
- 根脚本：`dev:react-test` / `dev:vue-test` / `dev:react-js-test` / `dev:vue-js-test`（示例应用）、`build`（构建 plugin）、`typecheck`（插件包 `tsc --noEmit`）、`test` / `test:watch` / `test:ui` / `test:coverage`、`fmt`、`commit`（commitizen）、`changeset` / `version-package` / `release` / `preflight`；其中 `release` 会先显式执行 `preflight`（fmt + typecheck + 覆盖率 + 构建）；`packages/plugin` 的 `prepublishOnly` **现为 `pnpm run typecheck && pnpm run build`**（0.10.2 → 0.10.3 时曾被移除、原位换成 `typecheck`，0.10.6 → 0.10.7 的版本提交中重新加回），因此 `changeset publish` / `pnpm publish` 在打包前也会跑一次类型与产物校验 —— 但它**不含 fmt 与覆盖率**，全量门禁仍只有 `pnpm release`（`preflight && changeset publish`）会跑。（质量门禁**不能**挂在根包的 `prepublish` 上：根包 `private: true`、其钩子不会在子包发布时触发；且 pnpm 11+ 的原生 `publish` 会执行 `prepublish`，会把构建带进 `pnpm install`。）

## 当前状态与注意事项

- 404 路由嵌套进根容器：`handleRootRoute`（route-tree.ts）将 notFound 路由追加为根容器 children 的最后一项（React 为 `{ path: '/*' }`，Vue 为 `{ path: '/:pathMatch(.*)*' }`，均为框架原生支持的嵌套通配形式，匹配优先级不变），根容器未生效（根目录无 `__layout__`，或沿用旧的 `__root__` 页面 / `keepRoot: true`）时 404 独立于路由表顶层、不嵌套于任何父路由；分组目录内的 `404` / `notfound` 因最终 path 与顶层 404 冲突而直接报错。单测见 `packages/test/__tests__/core/routes.test.ts` 的 formatRoutes 用例（此前 `packages/react-core` / `vue-core` 两个无插件参考实现也同步过该行为 —— vue-core 侧因 root children 统一为相对路径，404 子路由去掉前导斜杠；这两个包后来已被删除）
- 所有插件选项在 `packages/plugin/src/vite-plugin/types.ts` 中带英文 JSDoc（含 `@default` 默认值），随发布类型声明一起输出，用户在 IDE 中悬停即可查看；源码内其余注释（中文为主）保持原样，仅在打包产物中清除
- v0.10.0 已完成选项收敛：`routesFile` / `hmr` / `hmrDebounceMs` / `onGenerated` / `virtualModule` / `dryRun` 全部移除，虚拟模块成为唯一输出模式，`log: 'tree' | 'json'` 取代 `dryRun` 的预览能力
- v0.11.0 新增目录级布局 `__layout__` 与路由分组 `(group)`（见上文「核心能力」），并把 `__root__` / `keepRoot` / `type: 'wrap'` 标注 `@deprecated`（移除计划在 0.12.0 之后，行为在 0.11.x–0.12.x 保持不变）——**本次有三处既有行为改动**：① `__layout__.tsx` / `__layout__.vue` 变为**保留名** —— 此前该文件会被当作路径 `/__layout__` 的普通页面，改后该路由消失；② 此前 `(marketing)/pricing.tsx` 会生成字面 URL 段 `/(marketing)/pricing`，现在不再产生该段；③ 生成产物形态：叶子页面不再多套一层 index 子路由外壳（`{ path: '/about', children: [{ path: '', index: true, element }] }` → `{ path: '/about', element }`，Vue 为 `{ path: '/about', component }`），**只有节点确有子路由时**才拆出 index 子路由，有真子节点的节点产物不变
- v0.11.0 的跨版本数据出口改造（已完成）：`generateRoutes` / `generateRoutesTemplate` 由「只回传源码」改为回传 `GenerateRoutesOutput`（`code` / `routes` / `config` / `cachedRoutes` / `cachedConfigImports` / `cachedConfigs`），走**返回值**而非新增回调，`onCodeGenerated(code)` 签名保持不变。这两个函数与 `GenerateRoutesOutput` 都不在 `exports` 公开面（仅 `.` / `./react` / `./vue` / `./virtual`），外部使用者感知不到 —— 在此留痕是因为该出口已被 0.12.x 的 `preset` 元信息与 0.13.x 的浏览器快照预定复用，形状变化需在版本变更记录中可见。同时路由树序列化已归一到 `route-snapshot.ts`（`buildRouteSnapshot` / `toRoutesJson`），`log: 'json'` 的字段与书写顺序**逐字节不变**（inline snapshot 锁住），tree 侧展示用字段（如 `isRoot`）在投影时剔除、不进契约
- HMR 基于 Vite `hotUpdate` 钩子实现（该钩子自 Vite 6 引入，官方计划在未来 major 移除 `handleHotUpdate`）；`package.json` 已声明 `peerDependencies`（`vite: ^6.0.0 || ^7.0.0 || ^8.0.0`，react-router / vue-router 为可选 peer），此前 `peerDependenciesMeta` 因缺少对应的 `peerDependencies` 而不生效
- 每轮生成会先清除 `cachedRoutes` 上的 `lazyMode` 临时标记再由 `applyRouterLazyMode` 重新标记，避免增量重建时（用户移除 hydrateFallback 配置后）残留的 `'router'` 标记导致组件 import 缺失；回归测试见 `packages/test/__tests__/core/hydrate-fallback.test.ts`
- 虚拟模块自引用支持：`lazy: true` 时生成代码含 `import { lazy, Suspense } from 'react'`，@vitejs/plugin-react 会将虚拟模块识别为 React 模块并注入 Fast Refresh 自引用（`import * as __vite_react_currentExports from "<模块自身路径>"`）；虚拟模块没有磁盘文件，`resolveId` 需接住该自引用（含 `?t=` 查询串与反斜杠路径形式，查询串在返回值中保留），`load` 同样按去查询串的 id 匹配，否则 dev 下报 "Failed to resolve import ... Does the file exist?"；`lazy: false` 生成代码无 react import、不触发该机制。回归测试见 `packages/test/__tests__/vite-plugin/resolve-self-import.test.ts`
- 页面配置文件只允许 `export default`；包含具名导出的配置文件会被跳过并在控制台告警
- 使用 `hydrateFallbackElement`（JSX 元素）时配置文件扩展名必须是 `.config.tsx` / `.config.jsx`；使用 `HydrateFallback`（组件引用）时可用 `.config.ts` / `.config.js`
- 死代码清理已完成，仓库内不再有已知的未引用代码：已删除 `packages/react-core/src/router/autoRouter/createBaseRoutesLazy.tsx`（未被 `getRoutes.ts` 引用的懒加载版实现）、`packages/vue-core/src/components/HelloWorld.vue`（脚手架残留，vue-test 同名组件在用、未删）、`apps/vue-test/src/hooks/` 与 `apps/vue-test/src/utils/`（无调用方）、两处脚手架 svg 资源；插件源码中 `TopLevelScan.exportDefaultRefName` 只写不读字段、无调用方的 `LoggerOptions.silent` 选项、`HmrController.isRouteFile` 死接口均已移除
