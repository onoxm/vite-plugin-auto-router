# @onoxm/vite-plugin-auto-router

## 0.13.3

### Patch Changes

- `migrateConfig` 不再要求同时开启 `routeConfig`，单独使用也不会报错
  - 单独开启 `migrateConfig` 时只做文件名迁移：`__layout__.*` 与 pages 根目录的 `__root__.*` 重命名为 `+layout.*`（布局组件与配对配置一起改）
  - 独立配置文件 `*.config.*` 保持原样，只输出一次性提示，建议开启 `routeConfig` 以启用内联迁移
  - 同时开启 `routeConfig` 时行为不变：仍会把 `*.config.*` 搬进页面的内联 `routeConfig` 导出

## 0.13.2

### Patch Changes

- 新增 `@onoxm/vite-plugin-auto-router/preset-render` 子路径，导出 React / Vue 增强包共用的类型生成件渲染函数（`resolveTypesPath`、`renderRouteRegistry`、`renderParams` 等）。两个增强包改为复用该入口，生成件内容与之前逐字节一致；主包 peer 依赖下限同步提升到 `>=0.13.2`。
- 修复虚拟模块类型引用的注入位置：改为写入 `vite-env.d.ts` 文件头（三斜线指令必须早于任何语句），已存在但位于语句之后的引用会被挪到文件头。

  此前追加到文件末尾的写法，在已有声明（如 Unocss 的 `declare module 'virtual:uno.css'`）的 `vite-env.d.ts` 里会被 TypeScript 当成普通注释而完全忽略，导致 `virtual:onoxm-auto-router/*` 依旧解析失败。

## 0.13.1

### Patch Changes

- 目录布局的保留名由 `__layout__` 改为 `+layout`（如 `+layout.tsx` / `+layout.vue` / `+layout.config.ts`）
  - 规范名为 `+layout`；旧名 `__layout__` 仍可用，但构建时输出一次性弃用告警，将在 1.0 移除
  - 同一目录同时存在 `+layout` 与 `__layout__` 会报错（每个目录最多一个布局）
  - `migrateConfig` 会同时把旧布局文件名 `__layout__.*` 与 pages 根目录 `__root__.*` 重命名为 `+layout.*`（布局组件与配对配置一起改；`keepRoot: true` 时跳过 `__root__`）；`dry-run` 下只预览不落盘，目标文件已存在时报错
- 使用独立配置文件 `*.config.*` 时输出一次性提示：独立配置计划在 1.0 移除，建议改用页面内联 `routeConfig`，或开启 `migrateConfig` 自动迁移
  - 每个文件只提示一次（watch / HMR 不刷屏）；已被 `migrateConfig` 迁移删除的文件不再提示
- 修复 Vue 适配器在多级目录中丢弃 `+layout.vue`（只保留 `index.vue` 与顶层文件）的问题

## 0.13.0

### Minor Changes

- 新增独立配置模块出口：页面可以 `import cfg from './detail.route'` 后 `export const routeConfig = cfg`（或 `import routeConfig` + `export { routeConfig }`）。生成的路由文件复制 import 并以绑定展开运行时字段，构建期字段（`path` / `name` / `asIndex` / `type`）由插件轻量解析模块默认导出，必须为静态字面量
  - 模块默认导出必须是对象字面量或返回对象的调用；命名 / 命名空间导入、函数导出、无法解析的路径都会明确报错
  - 支持相对路径与 `@/` 别名；被页面 import 的配置模块变更时自动重新生成路由
  - 页面导出仍由 transform 剥离，import 语句保留（组件可能仍在使用）
- 新增插件选项 `migrateConfig`（默认关闭，需与 `routeConfig` 同时开启）：自动把与页面配对的 `*.config.*` 迁移为页面的内联 `routeConfig` 导出，并删除旧配置文件
  - 迁移会复制配置文件的 import（去重），dev 与 build 都会写盘；完成后输出进度摘要（`[i/n]` + 配置文件 → 页面）
  - 支持 `migrateConfig: 'dry-run'` 或 CLI `--dry-run`（`vite build -- --dry-run`）：只输出 `[dry-run]` 计划，不写页面、不删除配置文件
  - 支持对象形态 `migrateConfig: { configPattern, dryRun }`：`configPattern` 可单独指定迁移扫描的 glob（不传时沿用插件 `configPattern`），使迁移在 1.0 移除 `*.config.*` 扫描后仍可独立工作；`dryRun: true` 等价于 `'dry-run'`
  - 配置支持默认导出，也支持具名写法 `export const routeConfig = ...`
  - `defineConfig(...)` 包裹在迁移后一定会被移除；若来自 `virtual:onoxm-auto-router/{react|vue}`，会写成 `import type { RouteConfig }` + `export const routeConfig: RouteConfig = ...`
  - 只有能**无损内联**的文件才会迁移（配置形状受支持、无其他顶层语句、不引用本文件顶层定义、import 名不冲突）；其余文件跳过并告警，保留原文件
  - Vue 页面没有普通 `<script>` 时新建 `<script>` 块，已有 `<script setup>` 保持不变；setup 内同名导入会跳过以避免重复声明
  - 修复 Vue SFC 同时存在普通 `<script>` 与 `<script setup>` 时，`routeConfig` 被剥离后普通块只剩类型 import 导致生产构建报 `MISSING_EXPORT: "default"` 的问题：transform 会删除已无运行时内容的普通 `<script>` 块

## 0.12.3

### Patch Changes

- 页面产物中剥离 `routeConfig`（`enforce: 'pre'` transform）：页面 chunk 不再残留配置，React Fast Refresh 恢复正常；页面组件内部引用 `routeConfig` 会变成运行时 `ReferenceError`
- 文档补充剥离语义：页面组件内部不得引用 `routeConfig`，并同步更新 roadmap 现状。

## 0.12.2

### Patch Changes

- 内联 `routeConfig` 行为硬化：
  - 采用**严格 L2**：只允许字面量、import 绑定与全局自由标识符；引用本文件顶层 `const` / `let` / `var` / `function` / `class` 会在生成期报错（含文件路径与定义名），避免搬运快照带来的初始化副作用。对象键、参数 / 局部声明、类型位置同名不会误报
  - 插件消费字段（`path` / `name` / `replacePath` / `type` / `asIndex`）新增取值校验：内联配置非法直接报错，`*.config.*` 先告警以平滑迁移；静态不可判定的值跳过校验
  - 默认名 `routeConfig` 形状不符时由静默跳过改为告警（跨增量构建按文件去重）；自定义名仍直接报错
- 文档新增内联配置章节（用法、引用规则、Vue `<script>` 限制、字段校验）；修正 Vue 示例：普通 `<script>` 需带 `lang="ts"`，且与 `<script setup>` 共存时 setup 块需要有实际内容。

## 0.12.1

### Patch Changes

- 支持在页面文件内直接导出 `routeConfig`。
  - 新增 `routeConfig` 选项（默认关闭）：从 `.tsx` / `.vue` 页面提取内联路由配置，支持 `__layout__` 与 `asIndex`
  - 虚拟模块新增 `RouteConfig` 类型导出，配合 `import type` 使用可零运行时引入

## 0.12.0

### Minor Changes

- 58b2c37: - 新增**路由元信息输出 `preset` 选项**：把生成结果的末端数据交给用户函数，由主包统一写盘，用于产出路由清单、导航数据、类型声明等文件。
  - 回调入参 `PresetContext` 提供 `framework` / `projectRoot` / `pagesDir` / `typesDir` / `routesFile`，以及 **`routes: RouteRecord[]`**（按路由树前序遍历的扁平列表）与由其派生的 **`meta`**（`paths` / `patterns` / `names`）。`RouteRecord.path` 统一使用对外语法 `[id]`，动态参数已提取到 `params`，`parentPath` 可用于自行重建树形。`typesDir` 为 `vite-env.d.ts` 所在目录（相对项目根，项目根为空串），写在这里的 `.d.ts` 无需额外引用即可被 TypeScript 看到。
  - 回调返回 `{ files?, references? }`：`files` 由主包写盘（路径必须落在 `projectRoot` 内，内容未变化时不重写）；`references` 追加进 `vite-env.d.ts`，受现有 `injectTypes` 开关统一控制。
  - **仅在路由元信息变化时执行**：页面组件内容编辑不触发；新增/删除页面、改目录、改分组、改布局、改 `path` / `name` / 页面配置会触发。指纹状态随插件实例存活。
  - 支持传入数组，按配置顺序依次执行；多个 `preset` 输出同一路径时报错，不静默覆盖。空数组等价于未传，不产生任何开销。任一轮失败不记为已处理，下一轮自动重试。
  - 错误语义与现有生成流程一致：dev 下记录日志并继续运行，`vite build` 下让构建失败。
  - 类型从新子路径 `@onoxm/vite-plugin-auto-router/preset` 导入，该出口仅含类型、无运行时代码。
  - 新增**路由元信息虚拟模块 `virtual:onoxm-auto-router/meta`**：导出 `paths` / `patterns` / `names` 与默认导出对象，供增强包在运行时解析 `{ name }` / `{ path, params }` 导航目标。
    - dev 与 build 走同一条 `resolveId` / `load` 通道，不落盘、用户无需任何配置；数据与 `preset` 收到的 `meta` 同源。
    - 路由结构变化时才重新生成内容，纯组件编辑不会触发重载。
    - 已把官方 React 增强包的 `/navigation` 入口加入 `optimizeDeps.exclude`，避免依赖预打包阶段解析不到该虚拟模块。
  - 新增**页面配置项 `name`**：为路由指定唯一名称，默认等于解析后的最终路径。
    - 须为非空字符串，且在「显式 `name` ∪ 路径派生 `name`」的全集中不重复，否则在生成期报错。
    - 已确认**透传行为分框架**：React 侧在生成产物前剥离该字段（react-router 无此字段），Vue 侧原生保留。
  - 新增**内置日志预设 `log.tree` / `log.json`**（新运行时子路径 `@onoxm/vite-plugin-auto-router/log`）：作为 `preset` 条目传入即可输出与旧 `log` 选项完全一致的预览。
    - 与普通 preset 共享元信息指纹闸门，**只在路由结构变化时输出**；纯组件内容编辑、重复启动不会重复打印。
    - 不能与另一个日志标记或旧 `log` 选项同时配置，冲突时直接报错；仅配置日志标记时不写出任何文件。
    - 旧 `log` 选项标记为废弃，但保留「每次生成都打印」的原行为，直至 1.0。
  - 修复 **Vue 侧分组布局会抢占 `/` 的问题**：vue-router 要求每条记录都有 `path`，不占段容器只能写空串，而顶层的 `''` 会被归一化成 `/` 并压过首页路由（访问 `/` 只渲染壳组件）。分组本身不贡献真实目录段，容器必然落在顶层、没有父路由可挂，因此这类结构在 Vue 下**改为生成期报错**，并给出两条出口：给布局配置写显式 `path`（会占用一个段），或把壳放进真实目录（如 `user/__layout__.vue`）。React 侧的 pathless layout 不受影响。
- - 新增**插件选项 `typesDir`**：显式指定类型文件目录（相对项目根）。配置后 `vite-env.d.ts` 注入与 `onoxm-auto-router.d.ts`（增强包 preset 产物）都落在该目录，优先于自动探测；越出项目根直接报错。
    - `PresetContext.typesDir` 同步取该值，两个增强包无需改动即可跟随新位置。
  - 修复**类型文件位置探测在非 Vite 模板布局下失效**：未配置 `typesDir` 时，改为从 `pagesDir` 逐级向上查找最近的 `vite-env.d.ts`（例如 `src/renderer/pages` 命中 `src/renderer/vite-env.d.ts`），再回退 `src/` 与根目录。此前只认固定两级候选，Electron / monorepo 项目会在 `src/` 下多创建一个重复的 `vite-env.d.ts`。
  - 新增**扁平项目兜底**：任何位置都探测不到 `vite-env.d.ts` 时，有 `src/` 目录则沿用 `src/vite-env.d.ts`，没有 `src/` 目录则在项目根创建 `vite-env.d.ts`，不再凭空多出一个 `src/`。
  - **JS 项目跳过类型文件生成**：无 `tsconfig.json` 时，preset 产出的 `.d.ts` / `.d.mts` / `.d.cts` 不再写盘，`references` 也不注入；JSON、源码等普通产物不受影响。此前 JS 项目传入增强包 preset 会留下无法被消费的 `onoxm-auto-router.d.ts`。

## 0.11.2

### Patch Changes

- 内部重构：收敛生成入口的重复参数声明并收窄只自用的类型导出，**对外行为与公开 API 均不变**。
  - **两个生成入口的共用参数收敛为唯一声明点**：`generateRoutesTemplate`（`GenerateRoutesTemplateParams`）与内部的 `generateRoutes`（`GenerateRoutesParams`）此前各自声明同一组 4 个可选字段（`incremental` / `changedFiles` / `log` / `onCodeGenerated`），其中 3 条 JSDoc 逐字相同，改一处容易漏另一处。现抽出 `GenerateRoutesCommonParams` 作为唯一声明点，两个入口类型都 `extends` 它；导入方向本就是 `generate-routes-file → generator`，反向继承不成环。两个接口都不在公共入口导出，故不影响使用者。
  - **`ParsedFilePattern` 不再导出**：它是 `parseFilePattern` 的返回值，消费方（同模块的三个导出函数）都在本文件内，`utils` barrel 也从未再导出它 —— 属只自用的类型导出，与既有的导出面收窄同口径。若你曾从 `src/utils/files` 深路径导入该类型（非支持的用法），需改为本地声明。

## 0.11.1

### Patch Changes

- - 修复：配置文件里写 `path: ''` 此前是**静默无效**的配置，现改为**直接报错并点名文件**（页面配置与 `__layout__.config.*` 一视同仁）。
    - 根因：`path` 被取出来当 `replacePath` 用，而消费它的三处（`createBaseRoutes`、`buildLayoutContainer`、`replacePaths`）都只在**真值**时生效 —— 空串既不报错也不改产物，写的人只会以为配置生效了。
    - 空串本身也不表达任何意图：路由 path 恒由目录派生（分组目录则不含任何段），配置里没有「声明不占段」这件事。Vue 侧更险：`path: ''` 在 vue-router 里是**合法原生写法**（空 path 子路由精确匹配父路径），照搬进配置会被误当成「原生用法」。
    - 报错文案按文件种类给出可行出口：页面配置指向 `asIndex: true`（精确匹配自身 path）与「删掉配置文件」（配置可选，想停用配置删文件即可）；布局配置指向字面量 seg（如 `path: '/user'`）。

## 0.11.0

### Minor Changes

- 755b38c: - 新增**目录级布局 `__layout__`**：在目录里放一个 `__layout__.tsx`（Vue 为 `__layout__.vue`）即可把该目录变成布局容器，外壳与页面拆成两个文件。`__layout__.tsx` / `__layout__.vue` 自此是**保留名**：此前该文件会被当作路径 `/__layout__` 的普通页面，现在改为布局容器、不再出现在生成的路由表里。
  - 与 `type: 'wrap'` 的关键区别：`__layout__` **保留 index 层** —— 布局组件与 `__layout__.config.*` 的子树级字段落在容器节点，页面自身配置照常落在 index 子路由；`wrap` 会把页面的配置整份上提、吞掉 index 层。
  - URL 段继承所在目录（`user/__layout__` → `/user`）；在分组目录（如 `(marketing)/__layout__`）下不占 URL 段，React 生成**无 `path` 的 pathless layout route**，Vue 生成 **`path: ''` 的容器**。分组目录布局可在配置里写 `path: '/user'` 显式指定 URL 段（效果等价于 `user/__layout__`）。
  - pages 根目录的 `__layout__` 接替 `__root__` 成为根容器；与 `__root__` 并存会报错（`keepRoot: true` 时 `__root__` 保留为普通路由，不冲突）。顶层 `404` / `notfound` 嵌在根布局内。`__root__` 与 `keepRoot` 已标注 `@deprecated`，移除计划放到 0.12.0 之后。
  - 新增校验：同一目录出现多个布局文件报错；布局配置里出现 `type` 报错；分组目录布局配置里出现 `[currentPath]` 报错。
  - **`type: 'wrap'` 在 0.11.x–0.12.x 行为完全不变**（不告警、可继续使用），仅在类型上标注 `@deprecated`、README 中标注「不推荐用于新代码」并附迁移对照表；移除计划放到 0.12.0 之后。
  - d523f08: 新增**路由分组 `(group)`**：目录名用括号包裹后，仅用于组织文件，**不占用 URL 段**。
    - `order/(detail)/x` 与 `order/x` 得到**完全一致**的最终路径与树形 —— 建树、重复路径检测、`[currentPath]` 都只认剥掉分组段后的路径。分组可嵌套、可出现在任意层级。
    - 分组对重复路径检测透明：`(a)/x` 与 `(b)/x` 都解析为 `/x`，会按既有规则抛出重复路径错误。
    - **边角变化（本版本三处既有行为改动之一）**：此前 `(marketing)/pricing.tsx` 会生成字面 URL 段 `/(marketing)/pricing`，现在不再产生该段。另两处：`__layout__.tsx` / `__layout__.vue` 变为保留名（见上），以及下方 Patch Changes 的「生成产物形态变化」—— 叶子页面不再多套一层 index 子路由外壳。
    - **分组内不能放 `404` / `notfound`**：`(marketing)/404.tsx` 会和顶层 `404.tsx` 一样解析到 404 路径，几乎总是误写，插件改为**直接报错**并定位到具体文件与分组名；普通子目录（如 `pages/user/404.tsx`）行为不变。
    - 分组归属（`groupChain`）仅作内部元数据，供组内布局与预览使用（`log: 'tree'` 追加 `[group: a/b]`；`log: 'json'` 增加 `group` 字段），**不会**写进生成的 `routes` 数组对象字面量。

- 新增**页面配置项 `asIndex`**：把**叶子**页面下推为其自身 `path` 下的 **index 子路由** —— `pages/about.tsx` 配 `about.config.ts` 里的 `{ asIndex: true }`，生成 `{ path: '/about', children: [{ index: true, element }] }`（Vue 为 `{ path: '/about', children: [{ path: '', component }] }`）。
  - **产物形态按各框架原生规则**：React 的 index 子路由**没有 `path` 字段**（react-router 写作 `{ index: true }`），Vue 用 **`path: ''`** 表达 —— 由 adapter 翻译，配置入口与框架无关。
  - **只对叶子页面有意义**：节点**确有子路由**时本就会拆（见下方 Patch Changes），此时 `asIndex` 不改变结果；写成 `false` 等同于未设置。
  - **两处直接报错**（不静默忽略）：写在 `__layout__.config.*` 布局配置里，或与 `type: 'wrap'` 出现在同一页面配置里。
  - React 的 `PageConfig` 把 `index` 加入 `Omit` 名单：此前能把 `index` 写进配置并原样透传成路由字段，是**绕过拆分**的野路子，现由 `asIndex` 正式取代。
  - **顺带修正产物形态（React）**：有真子路由的页面此前生成的 index 子路由写作 `{ path: '', index: true, element }`，现按 react-router 规则去掉 `path: ''`（Vue 侧本就写作 `path: ''`，不受影响）。

### Patch Changes

- 4ea3a60: - 修复：页面源码里出现**带引号的正则字面量**（如 `/(?:from|import)\s*"(\/[^"]+)"/g`）时，该页面会被整体跳过。
  - 根因：组件默认导出预检 `hasDefaultExportInContent` 只跳过字符串与模板字面量、不识别正则字面量。正则内部的三个 `"` 被当成字符串定界符，从第 3 个引号起的「字符串」会一路吞掉紧随其后的 `export default`，该文件因此被判为「无默认导出」并从组件列表剔除，产物里再也看不到这个页面。（受影响的是读组件内容的路径：React 应用走 `checkComponentExists` 预检；Vue 的组件过滤只看文件名，不受影响。）
  - 修复：字符级扫描层新增 `skipRegexLiteral`，按「前一个有效记号」判据整体跳过一个正则字面量 —— 前面是运算符 / 分隔符 / 开括号，或 `return`、`typeof` 这类关键词之后才算正则开始；标识符、数字、`)`、`]` 之后按除号处理，`<` 之后同样按除号处理（否则 JSX 的 `</div>` 会被当成正则），`>` 只在构成箭头 `=>` 时才算（`() => /re/.test(x)`）。`hasDefaultExportInContent` 据此跳过正则，字符串扫描不再被正则里的引号带偏。
  - 同一类盲区一并收敛到 `skipRegexLiteral`（同一个根因，只是落在别的扫描路径上）：
    - `findMatchingBracket`：正则里的 `{}` `()` `[]` 会被当成配对字符、正则里的引号会停住字符串扫描，导致配对失败返回 -1；对象字面量、JSX 的 `{ expr }`、`minifyFunctionSource` 都走这个函数，一并受益。
    - `readAnyExpression`：正则里的 `,` `;` 曾被当成表达式终止符（`() => await /a,b/` 会被截成 `/a`），箭头函数体取值随之错位。
    - `scanTopLevel` 主循环：正则里的引号会被当成字符串定界符，而它找不到闭合引号时会直接 `break`，其后的 `export default` 与顶层声明再也扫不到。
    - `parseArrowBody` 的兜底循环与 `parseAnyValue`：前者漏跳正则会越界扫过对象末尾，后者原先没有「正则字面量」这一取值分支 —— 结果都是**整个 config 解析失败并被静默丢弃**（`parseConfigContent` 返回 null，连 warning 都没有）。现在正则值以源码片段形式原样输出（如 `pattern: /[{]"/g`），`() => /re/.test(x)` 这类箭头表达式体也能正常取值。
    - `scanStringAware`（`minifyFunctionSource` 压缩链路的逐字符扫描）：新增 `'/'` 扫描上下文，正则整体按「内容」透传 —— 此前 `() => /a  b/.test(x)` 会被压成 `/a b/`（匹配两个空格的正则换成了另一个正则），正则内部的 `{}` `()` 也不再被当成代码结构参与压缩与补分号判断。

- f6273c5: - **生成产物形态变化**：叶子页面不再多套一层 index 子路由外壳 —— 只有节点**确有子路由**时才拆成「节点外壳 + index 子路由」。此前 `pages/about.tsx` 生成 `{ path: '/about', children: [{ path: '', index: true, element }] }`（Vue 为 `{ path: '/about', children: [{ path: '', component }] }`），现在直接生成 `{ path: '/about', element }`；`pages/user/index.tsx` 同理。
  - 有真子路由的节点（如 `pages/user/index.tsx` + `pages/user/detail.tsx`）产物**不变**：页面配置照旧下推到 index 子路由，路径匹配结果也不变 —— 只是路由表少了一层无谓嵌套。
  - 若你有代码在逐字节比对生成结果、或依赖「每个页面节点下必有 index 子路由」做二次处理，需要同步调整。
- f6273c5: - 内部重构：路由树序列化归一 + 生成数据出口改造，**对外行为不变**。
  - **序列化收敛为单一实现点**：`preview.ts` 的 `log: 'tree' | 'json'` 与本地 devServer 各自实现了一份路由树序列化，含三个同名同责函数（`isIndexRoute` / `resolveComponentName` / `countRoutes`）与各自的树遍历 —— 0.11.x 正在改路径解析（分组段剥离、布局节点合成、`path` 改名），两份实现必然漂移。现抽 `core/route-snapshot.ts` 承载这三函数与「快照构建 `buildRouteSnapshot` + json 投影 `toRoutesJson`」，`preview.ts` 只留渲染（tree 与 json 消费同一份快照）。`log: 'json'` 的字段与书写顺序**逐字节不变**，由一条 inline snapshot 锁住（tree 侧展示用的字段如 `isRoot` 在投影时剔除、不进契约）。
  - **生成数据出口由「只回传源码」改为结构化返回值**：`generateRoutes` / `generateRoutesTemplate` 现回传 `GenerateRoutesOutput`（`code` / `routes` / `config` / `cachedRoutes` / `cachedConfigImports` / `cachedConfigs`）—— 此前这些数据随生成结束即丢弃，0.12.x 的 `preset` 元信息与 0.13.x 的浏览器快照都取不到。**走返回值而非新增回调**：`onCodeGenerated(code)` 的签名保持不变，既有调用方零改动。
  - **影响面**：上述两个函数、`GenerateRoutesOutput` 与 `onCodeGenerated` 都不在包的公开入口面（`exports` 仅映射 `.` / `./react` / `./vue` / `./virtual`），因此**外部使用者感知不到**。在此留档是因为该出口已成为 0.12.x `preset` 与 0.13.x 快照的**跨包契约**，它的形状变化需要留痕，避免 0.12.x 开工时无人知道它在 0.11.0 里刚变过。

## 0.10.7

### Patch Changes

- 发布链路加固与文档校订，**对外行为不变**。
  - **补回 `packages/plugin` 的发布门禁**：新增自包含的 `prepublishOnly`（`pnpm run typecheck && pnpm run build`），任何发布路径都会在打包前重建 `dist`，避免发出过期产物；根 `release` 的 `preflight` 门禁保持不变。
  - **两个尚未实现的增强包移出发布流程**：`.changeset/config.json` 的 `ignore` 加入 `@onoxm/auto-router-preset-react` 与 `@onoxm/auto-router-preset-vue`，避免 `changeset publish` 尝试推送只有 `package.json` + `LICENSE` 的空包。
  - 文档校订：`roadmap.md` 中过期的测试文件数（32 → 44）与 preset 骨架「工作区未提交」的表述，以及已被 P1-7 修复的 P1-6 失效引用。

## 0.10.6

### Patch Changes

- 内部重构：收敛七处重复实现，**对外行为不变**。
  - **单字符空白判定改为单一来源**：此前散在 4 个文件、5 处内联正则（`core/scanner.ts`、`parser/tokenizer.ts` 的 `WHITESPACE` 常量、`utils/minify-function.ts` 两处、`scripts/dts-postprocess.ts`），现统一走 `utils/string-scanner.ts` 的 `isWhitespaceChar`，语义与 `\s` 完全一致（含 Unicode 空白，未收窄行为）。`\s+` 这类「连续空白」模式不属于同一件事，保持原样。
  - **组件占位 key 的拼装收敛为 `makeComponentKey()`**：该格式是跨模块隐式契约（模板替换正则的 `\b` 边界判定与预览的查表都依赖它），此前在扫描器里手写三处，改格式只能靠全局搜索。
  - **`template-formatter.ts` 的两个框架包装合并为一个工厂**：React / Vue 两个导出原先除注入点外逐字相同。
  - **`config-parser.ts` 的取值解析只留共同那一步**：`defineConfig({...})` 的两种出现位置（`export default` 与变量初始化）原先各写一份「取首个实参对象字面量」，现共用 `parseCallObjectArgument()`；两处其余分支本就不同，未强行合并以免放宽语义。同时 `TopLevelScan` 的空值构造收敛为 `createEmptyTopLevelScan()`（接口加字段会直接编译失败，不再需要记得改两处）。
  - **`globMulti` 的分组 key 只取一次**：原先在预处理、结果初始化、文件分组循环里算三遍 `Object.keys(groups)`。按既有口径，此处只按「去掉重复调用」的可读性理由做，**不声称性能收益**。
  - **扫描器的组件阶段与配置阶段合并为一份骨架**：两处原先各写一遍「缓存命中即恢复 → `Promise.all` 并行 stat/读取 → 串行处理并复核 mtime」；现抽出 `forEachFileIncremental()`，两道增量闸的判据（`canReuseFromCache` / `canReuseByMtime`）各只有一处实现。串行顺序与闸门语义逐字保持 —— 组件名唯一化后缀的归属依赖处理顺序。
  - **配置里的函数 / CodeFragment 由两趟处理合并为一趟**：`replaceTopLevelRefsInContent`（改名）与 `helpers.formatFunction`（占位 key + 缓存源码）合并为 `core/scanner.ts` 的 `formatFunction(filePath, content, cachedFunctions, nameMap?)`，`utils/helpers` 的旧实现与 barrel 导出删除。顺带去掉了改名路径上随后补的那次冗余压缩：实测全量生成的 `minifyFunctionSource` 调用由 **28 次降到 24 次**（该 pass 只影响首次 dev/build；HMR 增量路径为 0 次）。

## 0.10.5

### Patch Changes

- 内部重构：收敛五处重复实现，**对外行为不变**。
  - **单字符空白判定改为单一来源**：此前散在 4 个文件、5 处内联正则（`core/scanner.ts`、`parser/tokenizer.ts` 的 `WHITESPACE` 常量、`utils/minify-function.ts` 两处、`scripts/dts-postprocess.ts`），现统一走 `utils/string-scanner.ts` 的 `isWhitespaceChar`，语义与 `\s` 完全一致（含 Unicode 空白，未收窄行为）。`\s+` 这类「连续空白」模式不属于同一件事，保持原样。
  - **组件占位 key 的拼装收敛为 `makeComponentKey()`**：该格式是跨模块隐式契约（模板替换正则的 `\b` 边界判定与预览的查表都依赖它），此前在扫描器里手写三处，改格式只能靠全局搜索。
  - **`template-formatter.ts` 的两个框架包装合并为一个工厂**：React / Vue 两个导出原先除注入点外逐字相同。
  - **`config-parser.ts` 的取值解析只留共同那一步**：`defineConfig({...})` 的两种出现位置（`export default` 与变量初始化）原先各写一份「取首个实参对象字面量」，现共用 `parseCallObjectArgument()`；两处其余分支本就不同，未强行合并以免放宽语义。同时 `TopLevelScan` 的空值构造收敛为 `createEmptyTopLevelScan()`（接口加字段会直接编译失败，不再需要记得改两处）。
  - **`globMulti` 的分组 key 只取一次**：原先在预处理、结果初始化、文件分组循环里算三遍 `Object.keys(groups)`。按既有口径，此处只按「去掉重复调用」的可读性理由做，**不声称性能收益**。

## 0.10.4

### Patch Changes

- 内部重构：清理死代码与重复实现，**对外行为不变**。
  - **`PageConfig` 类型改为单一来源**：生成路由文件里嵌的类型与随包发布的 `virtual.d.ts` 现在由同一份常量产生（此前是两处手写文本，只能靠人工同步）。消费方读到的声明与以前一致。
  - 删除不可达分支与冗余条件共 3 处（根路由的 404 兜底、单泛型尾逗号、表达式扫描的恒真判断），以及「是否 TS 项目」的第二份判定实现（`formatRoutesFile` 的 `isTs` 改为必填，判定只留 `useTs`）。
  - 收敛只服务测试的转发层：`core/routes-builder.ts` 不再转发路径工具 / 转换函数 / 树构建，`parser/index.ts` 不再导出全仓库无人引用的符号（各符号的归属模块因此可见）。
  - 合并重复实现：配置默认值改引 `DEFAULT_*` 常量、POSIX 路径归一改用既有工具、模板里的相同常量与相同 import 行归一、逐行扫描由两次并为一次。
  - 补充用例：默认值单一来源契约、`virtual.d.ts` 与渲染产物的一致性、`__root__` 下 404 的归属、Vue 不提供组件声明生成这一前提。

## 0.10.3

### Patch Changes

- 修复构建静默失败与路径处理问题，新增 `injectTypes` 开关，并修正包元数据。
  - **构建期路由生成失败不再被静默吞掉**：`vite build` 下若生成失败会让构建直接失败。此前只打印一条错误日志，构建仍以退出码 0 结束、产物里只剩一段占位注释。dev 下保持原有容错，不阻塞 dev server。
  - **新增 `injectTypes` 选项（默认 `true`）**：类型注入会改写受版本控制的 `src/vite-env.d.ts`，需要关掉时设为 `false` 即可；默认值与旧行为一致，不改变现有项目表现。
  - **Node 版本要求显式化**：新增 `engines`，要求 `^20.19.0 || >=22.12.0`（与 Vite 8 一致）。使用更早 Node 的项目安装时可能收到引擎不匹配的警告。
  - 重复路径的报错现在会指出冲突的 path 以及占用它的组件，便于定位来源。
  - 生成结果的顺序不再受文件系统返回顺序影响（此前同名组件的 `_1` 之类唯一化后缀归属可能跨机器变化）。
  - 目录名命中固定忽略列表而被跳过时会打一次提示（此前完全静默），便于发现「页面目录被规则吃掉」。
  - 路径处理统一按路径段边界进行，修正了把目录名前缀当作子串替换所产生的错误路径。
  - 包元数据修正：`exports` 各条件补齐 `default`、补上 `sideEffects: false`、`files` 补 `CHANGELOG.md`。
  - README 示例修正：组件 import 路径由 `./pages/...` 改为 `../pages/...`（原写法在默认布局下会生成冗余或失配的说明符）。

## 0.10.2

### Patch Changes

- 优化字符串替换规则及扫描器性能

## 0.10.1

### Patch Changes

- 生成完整的.d.ts文件，优化peerDependencies配置、警告提示以及路径解析

## 0.10.0

### Minor Changes

- 移除virtualModel、routesFile、hmr、hmrDebounceMs、dryRun和onGenerated参数，默认开启virtualModel模式，修复0.9.x不触发hmr功能的bug，将**404**页面移动到**root**页面下
