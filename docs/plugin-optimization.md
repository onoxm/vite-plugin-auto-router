# plugin 子包优化建议

> 审查对象：`packages/plugin`（`@onoxm/vite-plugin-auto-router` v0.10.2）
> 审查范围：`src/` 全部源码（core / parser / utils / vite-plugin 四层）、`vite.config.ts`、`scripts/`、`package.json`、`README.md` / `README.zh-CN.md`、`dist/` 构建产物
> 结论：整体质量良好——零依赖手写 tokenizer/parser、按 `projectRoot` 隔离的缓存、增量重建 + 虚拟模块 + `hotUpdate` HMR 的设计都成立，注释把「为什么」写得比较清楚。
>
> **当前状态（2026-09-26）**：P0–P5 已全部处理完毕，改动与验证见「已修复记录」；两项经评估后不采纳的方案见附录一（单文件打包）与附录二（正则缓存 key）。
>
> **P4 第二轮回审（2026-09-20 复审 → 2026-09-26 修复）**：换视角重审后新发现 **11 项**，靶子不是源码正确性，而是**测试真实性、发布链路、类型与运行时的一致性**——前三批都没覆盖到的面。其中 3 项曾用临时 vitest 用例实测复现（两处功能 bug + 一处与实现相反的测试断言），已随本轮修复闭环。**P4-1 的收尾改变了「测试文件数」这个常被引用的数字**（40 → 41），读到旧数字请以此为准。
>
> **P5 第三轮回审（2026-09-26 复审 → 2026-09-26 修复）**：靶子换成**失败可观测性（失败是否被吞掉、报错是否可定位）与「同一类问题只修了一处」的漏网**——前四批都在看源码正确性、测试与发布链路，这两块一直没人碰。7 项中 5 项曾用临时 vitest 探针实测（含一处「生产构建产出空路由却报成功」），已全部闭环；这一轮首次明确记录「已查证并排除」的项，避免下一轮重复劳动。
>
> ⚠️ **P5 起初被记成「8 项」，实际编号只到 P5-7**（`grep P5-8` 零命中）——「数量」是最容易写错、又最难被发现的字段，改文档时顺手核一遍。

## 总览

| 批次 | 编号 | 内容                                                                                                                                                              | 状态                                           |
| ---- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| P0   | 1–3  | 类型声明链断裂、`peerDependencies` 未声明、`.d.ts` 内联 `import('rolldown')`                                                                                      | 已修复（2026-09-13）                           |
| P1   | 4–7  | 日志双重前缀、lazy 裸模块、字符串字面量内替换、路径前缀按子串剥离                                                                                                 | 已修复（2026-09-13）                           |
| P2   | 8–10 | 正则缓存 key 改哈希、`LruMap` 淘汰 O(n)、`slice` 复制剩余整串                                                                                                     | P2-9 / P2-10 已修复；P2-8 **不采纳**（附录二） |
| P3   | 1–9  | 循环依赖、`any`、双来源常量、构建脚本内联、`rimraf`、死字段、`exports` 与包元数据、README 失实                                                                    | 已修复（2026-09-20）                           |
| P4   | 1–11 | 测试复刻逻辑已与实现背离、混合导入丢 `default` 名、模板字面量被改写、发布门禁失效、若干死代码与类型不诚实                                                         | 已修复（2026-09-26）                           |
| P5   | 1–7  | 生产构建吞掉生成失败、`indexExts` 死字段漏网、重复路径报错不可定位、忽略目录清单静默且未文档化、组件名碰撞的后缀不确定性、类型注入无法关闭、路径子串替换仍有 5 处 | 已修复（2026-09-26）                           |

---

## 已修复记录

> 详细的现象描述已移除，只保留改动、验证与可迁移结论。

| 编号  | 问题                                                                                                                         | 改动                                                                                                                                                            | 验证                                                                                                                                                 |
| ----- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0-1  | 类型声明链断裂（dts `include` 只列入口，`dist/src/{core,parser,utils}` 全缺）                                                | `vite.config.ts` 的 dts `include` 补 `src/core/**` / `src/parser/**` / `src/utils/**`                                                                           | 47 处相对引用、0 处悬空；`.d.ts` 9 → 37 个；消费端 tsc 通过                                                                                          |
| P0-2  | `peerDependencies` 根本没声明，版本约束全失效                                                                                | `package.json` 补 `peerDependencies`（`vite` 必需，`react-router`/`vue-router` 可选），清理 `peerDependenciesMeta` 里非法的 `version`                           | `exports` / `main` / `module` / `types` 指向文件全部存在                                                                                             |
| P0-3  | `.d.ts` 内联 `import('rolldown')`，严格消费端 TS2307                                                                         | `createPlugin.ts` 返回值 `satisfies Plugin` → 显式 `const plugin: Plugin`                                                                                       | 消费端 tsc 错误数 4 → 0；单测 32 文件 / 478 用例全绿                                                                                                 |
| P1-4  | 日志双重前缀（`logger` 与调用方各拼一次）                                                                                    | `logger.ts` 抽出 `PREFIX` 常量并新增幂等的 `stripPrefix()` 防御；`ensure-virtual-types.ts`、`generate-routes-file.ts` 去掉手写前缀                              | 新增 `utils/logger.test.ts`（10 用例）；构建 + 全量测试通过                                                                                          |
| P1-5  | lazy 动态导入可能是裸模块（`pagesDir` 落在路由文件目录下时产出 `import('pages/x.tsx')`）                                     | `utils/path.ts` 新增 `toRelativeSpecifier()`；`templates.ts`（React/Vue 各 2 处）与 `generator.ts` 的 router lazy 统一改用                                      | 新增 `core/relative-specifier.test.ts`（4 用例）；`apps/react-test` 端到端裸导入数为 0                                                               |
| P1-6  | `replaceVariableReferences` 在字符串字面量内替换（顶层单字符变量名会改坏字符串文本）                                         | `ScannerState` 增 `inString` 字段；`scanWithState` 让模板字面量的 `${...}` 插值按代码解析；`replaceVariableReferences` 遇 `state.inString` 原样输出             | 新增 `utils/scan-state.test.ts`（7 用例）；`core/top-level-defs.test.ts` 端到端用例；还原修复前源码复跑确认为红                                      |
| P1-6b | **修复中发现**：顶层定义**声明**的重命名用 `RegExp` 整词替换，同样改坏定义自身的字符串（`const a = '/a/b'` → `'/admina/b'`） | 新增 `replaceIdentifierOutsideStrings()`，替换 `scanAllFiles` 里的 `regexCache` + `new RegExp`（净删 12 行，并去掉正则转义分支）                                | 同上端到端用例断言 `const … = '/a/b'` 原样、引用已重命名                                                                                             |
| P1-7  | `getRawPathFromConfig` 用 `String.replace` 剥目录前缀（`'/pages-old'.replace('/pages','')` → `'-old'`）                      | `route-paths.ts` 新增 `stripDirPrefix()`，只在路径段边界处剥离；主分支与回退分支两处调用点改用                                                                  | 新增 4 个用例；还原修复前复跑，3 个边界用例分别报 `-old/user`、`-old`、`-old/x.conf.mts`                                                             |
| P2-9  | `LruMap` 淘汰是 O(n) 全量扫描最小时间戳，且同一毫秒内写入的条目时间戳相同、淘汰顺序不确定（文件头注释已自认）                | `utils/lru-map.ts` 改为基于 Map 插入序的真 LRU：`get` 命中 delete+set 移到尾部，`set` 满时删 `keys().next().value`；不再使用 `Date.now()`，删掉 `LruEntry` 包装 | 新增 `utils/lru-map.test.ts`（10 用例）；基准 maxSize=100 写入 5000 条：淘汰路径 **3.15 ms → 0.54 ms（5.8x）**；冻结时钟用例可复现旧实现的 FIFO 退化 |
| P2-10 | `scanTopLevel` 用 `src.slice(pos).startsWith(...)` 算关键字长度，每个声明复制一次剩余整串                                    | `parser/top-level-scanner.ts` 两处改为 `src.startsWith(keyword, pos)`；`const` 分支顺带简化（调用方已保证是 const/let/var）                                     | 新增 `parser/top-level-scanner.test.ts`（10 用例）；把 const 关键字长度故意改成 3 可复现 4 个用例变红                                                |

### P3 可维护性与工程化（2026-09-20）

| 编号 | 问题                                                                                                                     | 改动                                                                                                                                  | 验证                                                                                                                                                            |
| ---- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P3-1 | `utils/minify-function` 经 `../parser` barrel 引 tokenizer，而 `parser/object-parser` 反手引本文件，形成**值层循环依赖** | 改为直接引 `../parser/tokenizer`，绕开 barrel 中介                                                                                    | 静态 import 图扫描：值层环 4 → 3（剩余 3 条全为 type-only）；把引用临时改回 barrel 可复现该环                                                                   |
| P3-2 | `createPlugin.ts` 的 `let devServer: any`                                                                                | 改为 `ViteDevServer \| null`（`vite` 已是 peerDependency，vite 8 下可直接取）                                                         | `tsc -p packages/plugin --noEmit` 通过                                                                                                                          |
| P3-3 | `HMR_COMPONENT_EXTS` 与 adapter 的 `componentExts` 是同一份信息的两个来源                                                | `framework-adapters.ts` 导出 `frameworkAdapters` 映射；HMR 控制器与生成流程都从它取                                                   | 全量测试通过；扩展名只剩 adapter 一个维护点                                                                                                                     |
| P3-4 | 160 行 dts 后处理内联在 `vite.config.ts`；`stripComments` 不识别正则字面量                                               | 抽到 `scripts/dts-postprocess.ts`（`postProcessDts` / `stripComments` / `normalizeDts` 可单测），新增正则字面量识别（含字符类与转义） | 新增 `packages/test/__tests__/scripts/dts-postprocess.test.ts`（8 用例）；`tsconfig.json` 的 include 补 `scripts` 后类型检查通过；重新构建产物 .d.ts 仍为 37 个 |
| P3-5 | `build: "rimraf dist && vite build"` 是冗余前置                                                                          | 去掉 `rimraf` 依赖与前置命令，依赖 lib 模式默认 `emptyOutDir`                                                                         | 先放哨兵文件再构建：`dist/__sentinel__.txt` 构建后消失，确认输出目录确实被清空                                                                                  |
| P3-6 | `ProcessElementResult.isEmpty` 声明并赋值，但全仓库从未被读取                                                            | 删除该字段与赋值点                                                                                                                    | `tsc` 通过；全量测试通过                                                                                                                                        |
| P3-7 | `exports` 的 `types` 条件排在 `import` 之后、缺 `default`；包级缺 `sideEffects` / `repository` / `engines`               | 三处条件改为 `types` → `import` → `default`；补 `sideEffects: false`、`repository`、`engines`                                         | `exports` / `main` / `module` / `types` 指向文件全部存在；构建与测试通过                                                                                        |
| P3-8 | README 示例的组件 import 用了 `./`，但路由文件在 `src/router/`，应为 `../`                                               | React/Vue 两份 README 的 `pages/` 与 `views/` import 全部改为 `../`（**实测各 18 处**，原清单只记了 404 的 2 处）                     | grep 复核：`from './pages/` 与 `from './views/` 均为 0 处                                                                                                       |
| P3-9 | README 示例的 React `PageConfig` 漏了 `'lazy'`                                                                           | 两份 README 各 2 处补上 `'lazy'`；Vue 侧 `Omit<RouteRecordRaw, 'component' \| 'children'>` 与源码一致，无需改                         | 与 `templates.ts:14` 的定义比对一致                                                                                                                             |

### P4 测试真实性、发布链路与类型一致性（2026-09-26）

> 第二轮回审的 11 项。靶子不是源码正确性，而是「测试是否真的在测产品代码」「发布时门禁跑不跑」「类型声明与实现是否一致」这三块。

| 编号  | 问题                                                                                                                                                                                                                                                       | 改动                                                                                                                                                                                                                                                                                  | 验证                                                                                                                                                                              |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P4-1  | `vite-plugin/createPlugin.test.ts` 不 import 任何源码，在测试内**重写**了 `isRouteFile` / `scheduleRebuild`，副本已与真身背离 5 处（防抖值 200 vs 100、忽略规则 6 vs 7 条、扩展名硬编码、目录归属用 `startsWith`、无重入保护），其中一条断言与真身**相反** | 删除该文件；新增 `packages/test/__tests__/vite-plugin/hmr-controller.test.ts`，直接 `import { createHmrController }` + `vi.useFakeTimers()`，覆盖准入条件 / React·Vue 扩展名差异 / 7 条忽略规则 / 防抖边界 / 变更文件合并 / 逐文件 `invalidateCache` / 参数透传 / 重入排队 / 失败复位 | 18 用例全绿；`DEBOUNCE_MS` 写死 100 并加一条与 `HMR_DEBOUNCE_MS` 的等值断言（改常量即变红）；`views-something` 断言 `false`；React 下 `.vue` 断言 `false`                         |
| P4-2  | 混合导入 `import D, { n } from 'x'` 丢 default 名 —— `braceIdx < fromIdx` 恒成立使 default 分支**永不可达**                                                                                                                                                | `parser/top-level-scanner.ts` 新增 `recordDefaultImport()`，在分支判断**之前**无条件先记 default；删掉不可达的旧 `else` 分支（净删约 20 行）                                                                                                                                          | `top-level-scanner.test.ts` 新增 7 个导入解析用例；`imports.get('React')` 存在且 `kind === 'default'`                                                                             |
| P4-3  | `minifyFunctionSource` 逐行剥注释时未带跨行字符串状态，多行模板字面量的**内容被静默改写**（`// b` 被删、多插一个分号）                                                                                                                                     | `utils/string-scanner.ts` 的 `scanStringAware` 增第 4 参 `initialInString`；`minify-function.ts` 的 `stripLineComment` 增加「本行起点已在字符串内」分支、`scanLineForState` 传入 `state.inString`、`processBody` 按 `startedInString` 分流 trim 策略、行尾停在字符串内时用 `\n` 连接  | `minify-function.test.ts` 新增 5 个跨行模板用例；同时修掉改第一版时引入的「行注释吞掉下一行代码」回归（按 `startedInString` 分流后普通行仍 trim）                                 |
| P4-4  | `RouteObject.path` 声明必填，实现却处处兜底（React index 路由实际没有 `path`）                                                                                                                                                                             | `core/routes-builder.ts` 改 `path?: string` 并补说明 JSDoc                                                                                                                                                                                                                            | `tsc -p packages/plugin --noEmit` 一次暴露 5 个读点（`route-transforms:27`、`route-tree:79/83/85`），全部补 `?? ''` 后通过                                                        |
| P4-5  | `autoRouterExts` 全仓库零读取（死字段）；`componentExts` 用**位置索引**表达扩展名（`isTs ? [0] : [1]`）                                                                                                                                                    | 删 `autoRouterExts`；`componentExts` 改 `{ ts, js }` 命名对象；新增 `getComponentExt()` 按名取；generator / hmr-controller 改用 `Object.values`                                                                                                                                       | `routes.test.ts` 重写 3 例、`generator.test.ts` 同步；全量测试通过                                                                                                                |
| P4-6  | 发布链路无质量门禁：`prepublish` 在 `publish` 时不执行（只跑 `install`/`ci`），而 `files` 只含 `dist`，过期产物会被直接发出                                                                                                                                | 根脚本 `prepublish` → 更名 **`preflight`**（避免 pnpm 在 install 时误跑）；`release` 改为 `pnpm preflight && changeset publish`；`packages/plugin` 新增 `prepublishOnly: "pnpm --workspace-root run preflight"`                                                                       | 查 pnpm 11+ 生命周期：原生 `publish` **同时**执行 `prepublishOnly` 与 `prepublish`（与 npm 语义相反），故不能只挪位置、必须更名；根包 `private: true`，其钩子不会在子包发布时触发 |
| P4-7  | `files` 缺 `CHANGELOG.md`（changesets 产物不进 tarball）；`exports` 缺 `"./package.json"`；`module` 字段冗余；keywords 仅 3 个；缺 `homepage`/`bugs`                                                                                                       | `files` 补 `CHANGELOG.md`；`exports` 补 `"./package.json": "./package.json"`；删 `module`；keywords 3 → 9；补 `homepage` / `repository`（`directory: "packages/plugin"`）/ `bugs`                                                                                                     | 脚本核对 `main` / `types` / `exports` 共 13 个路径指向的文件**全部存在**（missing 0）                                                                                             |
| P4-8  | 死导出 `ScanState`（全仓库零引用）、tokenizer 死分支 `if (ch === '}') return i`、`readAnyExpression` 注释漏写 `)` `]`、`code-fragment.ts` / `preview.ts` 注释幽灵引用 `ast-parser.ts`、测试 describe 名同名残留                                            | 删 `ScanState` 与死分支；补注释；幽灵引用更正为 `parser/object-parser.ts`；`config-flow.test.ts` 等 3 处 describe 名改掉                                                                                                                                                              | grep 复核旧写法归零；全量测试通过                                                                                                                                                 |
| P4-9  | `StateTransitionCallback` 声明可返回 `{ continue: false; pos? }`（中断协议），但 `scanWithState` 内部**全是裸调用**、返回值一次未接                                                                                                                        | 类型收窄为 `=> void`（与 `scanStringAware` 那套真正消费返回值的契约区分开）                                                                                                                                                                                                           | `tsc -p packages/plugin --noEmit` 通过                                                                                                                                            |
| P4-10 | `utils/helpers.ts` 经 `../parser` **barrel** 引 parser（实际只用 `config-parser` 的三个符号），barrel 会放大成整棵 parser 子树（与 P3-1 同源）                                                                                                             | 改为直引 `../parser/config-parser`                                                                                                                                                                                                                                                    | import 图扫描：`utils/helpers.ts -> parser/index.ts` 这条边消失                                                                                                                   |
| P4-11 | 标识符字符集在 **4 处、2 种实现**里各维护一份（charCode 比较 + 3 处行内正则，后两处还在循环里对单字符跑正则）                                                                                                                                              | 新建 `utils/identifier-char.ts` 作为唯一维护点（全部基于 charCode，越界/空串返回 false）；`scan-state.ts` 删本地 `isWordCharCode`；`tokenizer.ts` 删 `JS_NAME_CHAR` / `JS_ATTR_NAME_CHAR`；`minify-function.ts` / `core/scanner.ts` / `template-formatter.ts` 的行内正则改函数调用    | 新增 `utils/identifier-char.test.ts`（含**扫源码**的契约用例：禁止旧正则写法在 owner 文件之外复现 + 「确实扫到了源码」的防空集断言）；全量测试通过；构建 `.d.ts` 37 → 38          |

### P5 失败可观测性与「只修了一处」的漏网（2026-09-26）

> 第三轮回审的 7 项。P0–P3 看源码正确性、P4 看测试与发布链路，这一轮的靶子换成**失败是否被吞掉 / 报错是否可定位**，以及**同一类问题是不是只修了 grep 命中的那一处**。

| 编号 | 问题                                                                                                                                                                                     | 改动                                                                                                                                                                                                                                                                                                    | 验证                                                                                                                                                                                                                                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P5-1 | `buildStart` 用 `.catch(logError)` 吞掉生成失败：`vite build` 退出码 0，产物里虚拟模块只剩 `// routes not ready yet` —— 路由全空却报构建成功（探针实测，含「直接调用确实会抛」的对照组） | `createPlugin.ts` 在 `configResolved` 记下 `resolvedConfig.command`；`buildStart` 改为 try/catch：`command === 'build'` 时 `throw err` 让构建失败，dev 分支保持只记日志                                                                                                                                 | 新增 `vite-plugin/build-failure.test.ts`：build 下 `rejects.toThrow(/Pages directory not found/)`、serve 下 `resolves` 且日志含 `Failed to generate routes`；把 `throw err` 换回 `logError` 后第一条用例变红                              |
| P5-2 | `GeneratorConfig.indexExts` 与 P4-5 删掉的 `autoRouterExts` **完全同类**（声明 + 两处赋值 + `src/` 内零读取），当时只删了一个                                                            | 删声明与 react/vue 两处赋值；`generator.test.ts` 的 mock 同步清理                                                                                                                                                                                                                                       | `grep indexExts packages/` 归零；`tsc -p packages/plugin` exit 0                                                                                                                                                                          |
| P5-3 | 两处判重只抛 `There cannot be duplicate paths in a route`，既无 path 也无来源（`pages/index.tsx` 与 `pages/home.tsx` 都会被归一化成 `/`）                                                | `utils/helpers.ts` 的 `hasDuplicateProperty` 改为 `findDuplicateProperty`（返回冲突值与**全部**命中项）；新增 `route-tree.ts::assertNoDuplicatePaths` 作为唯一消息构造点，`formatRoutes` 与 `handleRootRoute` 共用（放在 route-tree 里而非新模块，正是为了不引入 route-tree ↔ routes-builder 值层成环） | `routes.test.ts` 断言消息含 `"/" is used by 2 routes (element(src/pages/index.tsx), element(src/pages/home.tsx))`；`helpers.test.ts` 4 例覆盖冲突值 / 命中项 / 空数组 / 最早冲突项                                                        |
| P5-4 | 19 项忽略目录清单未文档化，且 `test` / `build` / `dist` 被静默跳过（探针实测：四个目录只扫到 `about`）                                                                                   | `utils/files.ts` 拆出 `ALWAYS_IGNORED_DIRECTORIES` 与 `CONTENT_UNRELATED_DIRECTORIES`；`globMulti` 收集后者命中的目录并 `warnSkippedDirectories` 提示一次（模块级去重，`clearFileCache` 复位）；README 中英各加「被忽略的目录」小节                                                                     | `utils/files.test.ts` 3 例：提示含被跳过路径、`node_modules` 与点前缀不提示、同一目录只提示一次；删掉 warn 调用后提示类用例变红                                                                                                           |
| P5-5 | 文件列表顺序完全由 `readdir` 决定，而组件名唯一化后缀 `_1` 的归属取决于处理顺序 —— 顺序一变产物就出现无意义差异                                                                          | `globMulti` 返回前对每组结果 `sort()`                                                                                                                                                                                                                                                                   | `utils/files.test.ts` 用 spy 让 `readdir` 返回**逆序**，断言结果仍为升序（不依赖「本机 readdir 恰好有序」这一点）；删掉 sort 后该用例变红                                                                                                 |
| P5-6 | 类型注入在 dev/build 都会改写用户受版本控制的 `vite-env.d.ts`，且无法关闭                                                                                                                | 新增 `injectTypes?: boolean`（默认 `true` 保持向后兼容，常量 `DEFAULT_INJECT_TYPES`）；`configResolved` 按它决定是否注入；`types.ts` 补 JSDoc；README 配置表与注入章节同步                                                                                                                              | `build-failure.test.ts`：默认会创建 `src/vite-env.d.ts`、`injectTypes: false` 时不创建                                                                                                                                                    |
| P5-7 | P1-7 立了「路径按段边界处理」的规矩但只修了被举报那一处，同类写法还留着 5 处                                                                                                             | `utils/path.ts` 新增 `stripDirPrefix`（从 route-paths 迁出，成为唯一实现点）与 `replaceBasename`（整段 basename 精确匹配）；`route-paths.ts` 3 处、`framework-adapters.ts` 2 处改用；`normalizeReactIndexPath` 的 `includes` 判断由 basename 匹配取代                                                   | 新增扫源码契约用例（`route-paths` / `framework-adapters` / `files` 三文件禁止实参非正则的 `replace`，含「确实扫到源码」的防空集断言）；把 `replaceBasename` 改回 `.replace` 后契约用例变红；`path.test.ts` 另加 11 例覆盖两个新函数的边界 |

**P5 验证链（2026-09-26，全绿）**：`tsc -p packages/plugin` exit 0；`tsc -p packages/test` **19 处**（与 P4 后持平，新增的 2 个测试文件贡献 0 处）；全量 vitest **43 文件 / 595 用例通过**（P4 后为 41 / 571）；构建 exit 0（5.32s），`dist` 内 `.d.ts` **38 个**、48 处相对引用 **0 处悬空**。P5-1 / P5-4 / P5-5 / P5-7 四条新契约都用**故意注入错误**验证了判别力（注入后对应用例变红，还原后复绿）。

**本轮验证链（2026-09-26，全绿）**：`tsc -p packages/plugin` exit 0；`tsc -p packages/test` 19 处既有类型债（较 P4 复审时的基线 30 处下降，降幅全部来自删除复刻测试，新增的两个测试文件贡献 0 处）；全量 vitest **41 文件 / 571 用例通过**；构建 exit 0（4.92s），`dist` 内 `.d.ts` 38 个、48 处相对引用 **0 处悬空**。

**体积代价（P0-1 实测）**：`dist` 未压缩 53.9 KB → 74.1 KB，**+20.2 KB 全部来自 `.d.ts`（9 → 37 个）**，JS 产物一字节未变（49.5 KB，运行时零成本）。npm tarball 经 gzip 后实际下载增量约 **8.3 KB**。（P1-5 ~ P1-7 累计新增运行时逻辑后，`dist` JS 产物为 **50.8 KB**——P1-6b 删掉的正则逻辑基本抵消了 P1-6 的扫描器增量。）

**可迁移结论**

1. **`satisfies T` 只做校验、不改变推导结果。** 想让声明产物出现 `T` 而不是展开后的字面量类型，必须写**显式类型注解**。P0-3 就是误以为「已经 `satisfies Plugin` 所以没问题」而踩的。
2. **判断内联 import 是否安全看「解析基准」。** `import('rolldown')` 写在插件自己的 `.d.ts` 里 → 由本包依赖解析（没声明就失败）；写成 `import('vite').Plugin` → 由 vite 自己的 node_modules 解析。把类型收敛到 `Plugin` 从而同时兼容 vite 6/7 消费端。
3. **`peerDependenciesMeta` 只认 `optional`**，写 `version` 是无效字段（版本范围必须写在 `peerDependencies`）。
4. **`.d.ts` 里任何相对 `import` / `export ... from` 都必须能在产物中找到对应文件**——TS 会递归解析到叶子，与「用户会不会 import 它」无关。
5. **`path.relative` 的结果不能直接当模块说明符。** 目标位于基准目录**之下**时返回 `pages/x.tsx`（不带 `./`），拼进 `import(...)` 会被当成裸模块（node_modules 包名）。凡拼动态 import 的位置都应过一遍 `toRelativeSpecifier()`。用 `String.replace` 剥目录前缀同样不可靠——子串匹配，且只替换首次出现。
6. **日志前缀只能有单一维护点，防御要做在 formatter 侧。** 调用方手写前缀 + 统一 formatter 各拼一次就是双重前缀；判断必须针对 `LEVEL:` **之后**的消息而非整串，否则 `[onoxm-auto-router] WARN: [onoxm-auto-router] ...` 依然漏网。
7. **「字符串字面量内不做替换」这个上下文必须由扫描器暴露，回调方无法自行判断。** 逐字符回调的扫描器若不把 `inString` 放进状态，回调只能看到「一个字符」；一旦替换目标是单字符标识符，字符串里所有同名内容都会被静默改写。正则在这一点上无能为力——`\b` 只保证词边界，不认识引号。同一个文件里同时存在 `replaceVariableReferences`（扫描器实现）与 `new RegExp('\\b' + name + '\\b')`（顶层定义重命名）两条路径，就是同一个坑踩了两次。
8. **「跳过字符串」不能连模板字面量的 `${...}` 一起跳过。** 插值内部是代码而非文本；把整个反引号字面量一刀切成字符串，会让插值里的引用不再被重命名——反而引入新 bug（原实现对单字符名是「恰好能改对」的）。正确做法是插值时切回代码模式，且内部花括号仍按普通代码解析，否则 `${fn({ name })}` 这类对象简写会因上下文状态丢失而被展开错。
9. **剥路径前缀只能按段边界匹配，不能子串替换。** `String.replace(prefix, '')` 既只替换首次出现，又不校验边界，`pagesDir = '/pages'` 遇到 `/pages-old/` 就会截成 `-old/...`。这类函数在正常布局下测不出来（文件必然位于 `pagesDir` 之下），只有构造越界输入才能暴露。
10. **回归用例要验证「修复前为红」。** 本次各条都用临时还原源码复跑过——否则很容易写出「改前改后都绿」的无效用例。行为等价的重构（如 P2-10）无法这样验证，退而求其次：故意注入错误（把关键字长度改错）确认用例会变红。
11. **不要凭直觉把长字符串 key 换成哈希 key。** JS 里 `String.prototype.join` 是原生 memcpy，V8 的字符串哈希也是原生实现且会缓存；而 JS 层逐字符哈希是解释执行的算术循环，随规模线性变慢。实测（P2-8）：120 个 key 时哈希快 10%（噪声级），1200 个 key 时**慢 2.84 倍**。凡「把 O(n) 的原生操作换成 O(n) 的 JS 循环」的优化，都要先基准测试再决定。
12. **微优化的收益必须先看「占整体操作的比例」。** P2-8 想优化的 key 构造只占 `formatTemplateCommon` 全量的约 3%（120 个 key：0.005 ms / 0.189 ms），即使优化到 0 也几乎不可感知；而正则替换本身才是耗时主体。先量化占比，再决定值不值得引入复杂度。
13. **`Date.now()` 不能当 LRU 的访问序。** 同一毫秒内的多次访问时间戳相同，淘汰退化为「按 Map 迭代序」，即 FIFO。用 Map 的插入序（`get` 命中 delete+set 移到尾部）即可得到 O(1) 淘汰且完全确定性的 LRU。
14. **`import type` 造成的环是「假环」，barrel 造成的值层环才是真环。** 修复 P3-1 时用静态 import 图扫描发现 4 条环，剔除 type-only 导入后只剩 1 条 —— 正是 `parser/index → config-parser → object-parser → minify-function → parser/index` 这条值层环。`core/routes-builder` 与 `route-paths` / `route-tree` / `route-transforms` 之间的 3 条全部由 `import type { FrameworkConfig, RouteObject }` 构成，运行时会被完全消除，**不需要修**。判断「要不要动」的判据是类型层还是值层，不是环的数量。
15. **barrel 文件是循环依赖的放大器。** `utils/minify-function` 只用到 tokenizer 的三个函数，却因为写 `from '../parser'` 把整个 parser 子树（含反手引它的 `object-parser`）拖进了依赖图。**只用一个子模块时就直引该子模块**，barrel 适合「消费方需要其中大部分」的场景。
16. **同一份配置信息不能有两个来源。** 组件扩展名同时存在于 `HMR_COMPONENT_EXTS` 与 adapter 的 `componentExts`，改一处漏一处只是时间问题。正确做法是让 adapter 做唯一维护点（导出 `frameworkAdapters` 映射），其余消费方一律从它取 —— 本质要求是「HMR 与生成流程必须对同一份目录/扩展名达成共识」。
17. **验证「清空输出目录」这类默认行为，要放哨兵文件再看它是否消失。** 去掉 `rimraf` 的风险全在「lib 模式默认 `emptyOutDir` 到底生不生效」这个假设上，而构建日志不会告诉你答案。放一个 `dist/__sentinel__.txt` 进去、构建后检查存在性，一条命令就能把假设变成事实。
18. **剥注释的解析器必须认识正则字面量。** `stripComments` 只跳过字符串与注释时，正则里的引号（如 `/a'b/`）会被当成字符串起始并一路吞到下一个引号，后面的注释因此没被剥离。判据是「前一个有效字符是否处于表达式位置」（标识符 / 数字 / `)` / `]` 之后是除法，否则可能是正则），并且要处理字符类 `[...]` 与转义。
19. **「绿着，但测的不是产品代码」是最危险的一类测试。** 复刻式测试（把实现复制到测试里）会随源码演进**静默**失真，且失真方向可以完全相反 —— `createPlugin.test.ts` 既把防抖值记成 200（真身 100），又把 `views-something/` 断言成 `true`（真身 `false`）。判据很简单：**测试文件里有没有被复制过来的逻辑**；只要有一份，它的绿灯就不构成证据。改法是让测试直接驱动真源码，并额外留一条「与真实常量等值」的断言，把常量漂移暴露成红灯。
20. **不可达分支是「改错了也没人知道」的温床，而它常常是判断顺序写反造成的。** `import D, { n } from 'x'` 的 default 解析分支长期不可达，只因它排在「先看有没有 `{`」的判断之后。修法不是去调 `braceIdx < fromIdx` 的比较，而是在分支**之前**先做一次无条件、可独立判断的解析。凡「这段代码好像从没跑过」的地方，先看它前面有没有一个更宽松的早退条件。
21. **逐行处理多行文本，必须把「上一行结束时的字符串状态」当入参传下去。** 剥注释、压缩、按行改写全属此类；少了这个入参，字符串字面量里的内容会被当代码处理（P4-3：`// b` 被删、模板字面量被插分号）。**且 trim 策略要按「本行起点是否已在字符串内」分流** —— 字符串内的行不能 trim、代码行仍要 trim，一刀切任一边都会引入回归（第一版改动就是这样把「行注释吞掉下一行」的旧 bug 带回来的）。
22. **「收紧一个声明必填、实现处处兜底的字段」= 让编译器替你做读点普查；而「索引 vs 命名」的分歧说明隐式契约已经不稳。** `path: string` → `path?: string` 一次暴露 5 个读点，比人工 grep 可靠；反过来，**实现里的兜底代码就是类型说错了的证据**。同理 `componentExts[0]` 靠「索引 0 永远是 ts」这种没人写下来的约定工作，Vue 只有一个元素时还要 `?? componentExts[0]` 兜底 —— 这个兜底本身就是信号，改成 `{ ts, js }` 后 `Object.values()` 也能自然拿到全部扩展名。
23. **发布生命周期要按「实际用哪个包管理器发」来查，不能照搬 npm 文档。** pnpm 11+ 的 `publish` 是原生实现，其生命周期**同时包含 `prepublishOnly` 与 `prepublish`**；而 npm 的 `prepublish` 只在 `install`/`ci` 跑。结论因此反转：门禁不能只「挪到 `prepublishOnly`」，根脚本还必须**改名**（`prepublish` → `preflight`），否则 `pnpm install` 会连带跑一遍构建。顺带：npm 的 always-included 清单（`package.json` / `README` / `LICENSE` / `main` / `bin` 指向的文件）**不含 `CHANGELOG.md`**，changesets 的产物必须显式写进 `files`。
24. **「零引用导出」与「声明了却不消费的协议」都是负债，后者更糟。** `ScanState` 没有任何引用点，删掉即可；而 `StateTransitionCallback` 声明了 `{ continue: false }` 的中断语义、实现却从不接返回值 —— 它**看起来可用**，调用方照着类型写会静默无效。**要么真正实现协议，要么把类型收窄到实现实际支持的形态**，别留中间态。
25. **同一件事的实现最好只剩一个维护点，且判据要能被自动检查。** P4-11 把「标识符字符集」从 4 处收敛到 `utils/identifier-char.ts` 一处之后，补了一条**扫源码的契约测试**（禁止旧正则写法在 owner 文件之外复现），并配一条「确实扫到了源码」的防空集断言 —— 否则扫描器一旦因路径写错而扫到 0 个文件，用例会「全绿通过」。**凡是靠扫描/遍历来证明某事的测试，都要先证明它真的看到了东西。**
26. **失败被 `catch` 之后降级成日志，会让失败看起来像成功。** P5-1 的 `buildStart` 只是把生成错误 `.catch(err => logError(...))`，于是 `vite build` 退出码 0、产物里虚拟模块只剩一行占位注释 —— 路由全空，而「配置写错了」与「产物是空的」之间的因果链被彻底切断。判据是**问一句「这个失败会让谁停下来」**：答案若是「没有人」，那它就不是容错、而是掩盖。dev 下容错是对的（不该阻塞 dev server），build 下必须让构建失败。
27. **修「同一类问题」时要先泛化判据，再落成一条能自动跑的检查。** P4-5 删 `autoRouterExts` 时留下了同类的 `indexExts`（P5-2）；P1-7 修 `stripDirPrefix` 时留下了另 5 处 `String.replace`（P5-7）。两次都不是「没看仔细」，而是**改动范围被 grep 命中的那一处框住了**。做法：改完一类问题，把判据写成扫源码的契约用例（P4-11 的字符集、P5-7 的路径 replace），让它替你在下一轮发现漏网。
28. **报错里没有「被撞的是什么」等于没有报错。** `There cannot be duplicate paths in a route` 在 `pages/index.tsx` + `pages/home.tsx` 这种最常见组合下毫无指向 —— 两条路由被同一条归一化规则映射成 `/`，从目录结构上根本看不出来。报错至少要给出**冲突的值**与**全部来源**；这要求判重函数从「返回 boolean」变成「返回冲突详情」，而「boolean 够用」正是当初写它的理由。
29. **顺序是一种契约，要钉在数据出口，而不是继承环境默认行为。** `readdir` 未承诺有序，而组件名唯一化后缀 `_1` 的归属取决于处理顺序（P5-5）。在 `globMulti` 返回前排一次序，比在每个消费点各自排序可靠 —— 后者一定会漏，而且漏了不报错，只会让产物在不同机器上悄悄不同。
30. **静默跳过至少要留下一条可行动的提示，并且要区分「显然的」与「易误解的」。** 全部提示会刷屏（`node_modules` 每次遍历都命中），全不提示则「页面凭空消失」（`views/test/` 被跳过时零日志）。按名字分组、只提示易误解的那批（`test` / `build` / `dist` …）、对「已提示过的路径」去重 —— 三条一起才既安静又不哑。同时这份清单必须写进 README：它的唯一来源是源码里的常量，用户没有别的途径知道。
31. **给「默认会发生、且会改用户文件」的能力加开关时，默认值必须保持向后兼容，且要和文档同步。** `injectTypes` 默认 `true`（P5-6），而不是顺手改成「只在 dev 注入」—— 后者会让从未跑过 dev 的 CI 项目拿不到类型注入。**别把「提供开关」当成「改默认行为」的机会**，这两件事的风险完全不同。
32. **契约测试宁可窄而准，也不要宽而假。** P5-7 只扫三个路径处理文件，而不是全仓库禁止 `.replace(变量)` —— 后者会把 `normalizePathWithWindows` 里合法的正则替换（`WINDOWS_SLASH_REGEX`）一起误报，让人学会忽略这条测试。窄范围 + 防空集断言（先证明扫到了源码）+ 允许正则字面量，是可维护的底线。

---

## 附录一：单文件打包（`bundleTypes`）方案评估

> **结论：暂不采用，保留当前「多文件 `.d.ts`」方案。** 以下为决策依据，供将来重新评估时直接复用。

### 背景

P0-1 修复后产物里有 37 个 `.d.ts`，其中 `src/core/`、`src/parser/`、`src/utils/` 下的文件用户不会直接 import，但为了支撑公开入口的相对引用而必须存在。很自然的想法是改用「单文件打包」——把整棵类型树内联进入口 `.d.ts`、内部文件不再输出，让产物只保留公开面。

### 事实核查

| #   | 事实                                                                   | 依据                                                                       |
| --- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | 选项已改名：v5 中为 `bundleTypes`，`rollupTypes` 不存在                | 全量检索 `unplugin-dts/dist`、`vite-plugin-dts/dist`，`rollupTypes` 零匹配 |
| 2   | `@microsoft/api-extractor` 是 optional peer，当前**未安装**            | `unplugin-dts/package.json` 的 `peerDependencies` / `peerDependenciesMeta` |
| 3   | 打包后会 `unlink` 掉所有中间 `.d.ts`，只留 bundle                      | `unplugin-dts/dist/shared/unplugin-dts.DT1hQJb9.mjs` 的 `emitOutput`       |
| 4   | 多入口被支持：`multiple` 时逐个入口分别打包，各得一份 bundle           | 同上，`if (multiple) … runParallel(entryNames, rollup)`                    |
| 5   | 默认 `extractorMessageReporting.default.logLevel = "none"`，告警被关闭 | 同上，`bundleDtsFiles` 的默认 configObject                                 |

### 逐条影响

1. **改名的陷阱**：继续写 `rollupTypes: true` 会被**静默忽略**——不报错、不生效，排查成本很高。
2. **依赖缺失会进入「半吊子状态」**：未装 api-extractor 时，`bundleTypes` 只打印 `Failed to load '@microsoft/api-extractor'` 并跳过打包；但因 `bundleTypes` 会强制 `insertTypesEntry = true`，`dist/` 下会多出 `index.d.ts` / `react.d.ts` / `vue.d.ts` 三个入口 stub（与 `dist/index.js` 同名同级），结果是「内部 `.d.ts` 仍在 + 多出 3 个 stub」，比现状更乱。
3. **发布配置必须同步改**：中间产物被删后，`package.json` 的 `types`、`exports['.']`、`exports['./react']`、`exports['./vue']` 四处路径都要改成 `dist/{index,react,vue}.d.ts`；`./virtual` 的 `virtual.d.ts` 拷贝目标也要从 `dist/src/` 迁出。
4. **静默丢类型的风险**：第 5 条把 API Extractor 的 `ae-forgotten-export` 等告警关掉了，类型内联失败时会静默退化成 `any` 而构建依旧绿色。本包公开面很窄（`vite-plugin/types.ts` 仅依赖 `LogMode`，`createVitePlugin` 返回 `Plugin<any>`，`clearRoutesCache` 返回 `void`），未触及 react-router / vue-router 类型，因此「Unable to follow symbol」这类硬失败概率低——但静默退化无法被察觉。
5. **现有 JSDoc 不变式会被削弱**：`stripNonOptionDtsComments()` 依赖「`interface OnoVitePluginOptionsBase` 只出现在一个文件里」来决定跳过注释剥离；打包后该 interface 会被内联进每个 bundle（3 份），「注释只保留一处」不再成立，需重新设计这段后处理。

### 收益 / 成本

- **收益**：产物观感更干净；IDE 跳转不再进入 `dist/src/**`；公开面与产物一致。
- **成本**：新增重量级依赖（且与 TypeScript 版本耦合——其错误提示明确要求「TypeScript 版本与 api-extractor 内部使用的一致」）；改动发布配置 4 处路径 + `virtual.d.ts` 位置；削弱现有 JSDoc 不变式；引入一个默认静默的失败面。
- 关键前提：**当前 38 个 `.d.ts` 不是缺陷**（48 处相对引用、0 处悬空，已验证）。精确定量（2026-09-13）：从 4 个公开入口做可达性分析，**24 个文件（15.2 KB）是引用链必需**，13 个（9.7 KB，含 `templates` / `routes-builder` / `hmr-controller` 等）属于「按目录 glob」相对「精确闭包」的超额——用精确清单替代 glob 最多省 9.7 KB（gzip 后约 4 KB），代价是回到「漏配即静默断链」的 P0-1 失败模式，不值得。本方案解决的是观感，不是错误。（注：P4-11 新增 `utils/identifier-char.ts` 后由 37 → **38 个** / 47 → 48 处；上表 P0-1、P3-4 行里的 37 是当时的记录值。）

### 建议

保留现状。将来在以下条件出现时再整体实施：

1. 要正式对外承诺 public API 面（如发布 1.0、需要生成 API 报告）；
2. 内部 `.d.ts` 造成实际困扰（体积审计、IDE 跳转不可接受）。

届时应作为独立任务一次做完：安装 `@microsoft/api-extractor` → 改 `bundleTypes: true` → 同步 `package.json` 全部 `types` 路径 → 迁移 `virtual.d.ts` → 重做注释后处理 → 用消费端 `tsc --skipLibCheck false` 复验。

> 备注：若只想让公开类型面更自洽，还有一个零成本方案——在 `src/index.ts` / `react.ts` / `vue.ts` 显式 `export type { LogMode } from './utils'`，使 `OnoVitePluginOptionsBase.log` 依赖的类型成为显式公开导出，而不是依赖内部文件的可达性。属于 API 面决策，非必需。

---

## 附录二：正则缓存 key 改哈希（P2-8）方案评估

> **结论：不采纳，保留 `keys.join('|')`。** 以下为基准实测数据，供将来重新评估时直接复用。

### 原始设想

`core/template-formatter.ts` 的正则缓存以「全部路由 key + 全部函数 key」拼接成的长串作为 key，设想是「每次格式化都要构造几十 KB 的字符串、让 Map 做 O(n) 哈希」，因此改成「条目数 + 总字符数 + 轻量哈希」可以「命中率不变而开销骤降」。

### 实测（vitest 内以 `performance.now()` 计时，20 组预热后取均值）

构造的 key 集：`element(pages/SectionNPage.tsx)` + `src/pages/SectionN.config.ts-topLevel-0`，各 N 个。

| 规模                     | 旧：`keys.join('\|')` | 新：双种子 FNV-1a | 结果               |
| ------------------------ | --------------------- | ----------------- | ------------------ |
| 120 个 key / 4300 字符   | 0.00905 ms/op         | 0.00818 ms/op     | 新快 10%（噪声级） |
| 240 个 key / 8660 字符   | 0.01768 ms/op         | 0.01675 ms/op     | 新快 5%            |
| 1200 个 key / 44180 字符 | 0.02849 ms/op         | 0.08087 ms/op     | **新慢 2.84 倍**   |

（对照方式已忠实复现真实路径：每次迭代**新建**字符串，随后 `Map.set` + `Map.get`。若复用同一个字符串对象，V8 会复用其缓存哈希，比较就失真了——第一版基准就是这么写错的，得出「两者都接近 0」的假象。）

### 为什么假设不成立

1. **`join` 是原生实现。** 它是 memcpy 级别的操作，不受 JS 解释执行开销拖累。
2. **V8 的字符串哈希也是原生实现**，并且哈希值会缓存在字符串对象上；`Map` 对长 key 的查找并不像想象中那样昂贵。
3. **JS 层逐字符哈希是算术循环。** 每个字符要 `charCodeAt` + 两次 `Math.imul`（双种子），22K 字符就是约 9 万次算术操作——规模越大越吃亏，与「避免 O(n)」的直觉正好相反。
4. **即使优化到极致也不值得。** 端到端实测（120 个 key）：`formatTemplateCommon` 全量 0.189 ms/op，而 key 构造只占 0.005 ms/op ≈ **2.8%**；耗时主体是那条约 360 个分支的巨型 alternation 正则匹配。缓存查找这条路径上没有值得一提的优化空间。

### 若将来确实要动这块

真正的结构性加速点不是换 key 的表示，而是**不做 key 的字符级计算**——例如给扫描上下文加一个「路由/函数集合版本号」，命中时用 `Map 实例 + version` 这类 O(1) 标识直接取正则。但那要把版本号维护进 `scanner.ts` 的每次变更路径，属于跨模块改动；在 key 构造只占 2.8% 的前提下（且它本身不是瓶颈），收益不足以支撑这个复杂度。

### 本次保留的产物

- `template-formatter.ts` **未改动**（保持 `buildRegexKey` = `keys.join('|')`）。
- 新增 `packages/test/__tests__/core/template-formatter-cache.test.ts`（3 用例）：固化「同一 key 集合重复格式化结果一致」「不同 key 集合不会串用缓存的正则」「缓存条数超过上限（50）后结果仍正确」三条语义，**不约束 key 的构造方式**（避免把实现细节固化进测试）。

---

## 后续可评估项

前两项已评估但当前不采用，将来条件变化时再动：

1. **单文件打包（`bundleTypes`）**——理由见附录一；注意不要按 `rollupTypes: true` 去改（该选项名在 vite-plugin-dts v5 已失效，现名为 `bundleTypes`）。
2. **正则缓存 key**——理由见附录二；不要照着「换成长度 + 轻量哈希」去改。

另有两项 P4 复审时查证过、但**判定够不上「条目」**的观察，一并留档：

3. **`utils/path.ts` 的 `getRelativePath` 返回未归一化的平台路径**——三处调用点各自包了一层 `normalizePathWithWindows`。这是「调用点重复同一包装」而非缺陷；若要收敛可在函数内直接归一，但需同步改 `path.test.ts` 的期望值。
4. **`parser/top-level-scanner.ts` 声明分支里的 `pos` 双加**（`pos` 已跳过关键字，`return { pos: pos + keywordLen }` 又加一次）——实测 `const { a } = obj\nconst b = 1` 仍能正确解析出 `b`，**未产生可观测后果**，属笔误级；本轮未动。

P4 的 11 项、P5 的 7 项均已修复，改动与验证见「已修复记录」对应表格。新增问题请追加到「总览」并同步 `docs/roadmap.md` 的备忘。

### 已查证并排除的项（P5 复审，2026-09-26）

以下均已核对，**不是问题**，留档避免下一轮重复投入：

- `parser/config-parser.ts:251/274` 的裸 `catch {}` —— 是文档化的「解析失败返回 `null`」契约，上游对 `null` 有告警，**不是静默吞错**。
- Vue 丢弃「嵌套目录里非 `index.vue`」的文件（实测：`about/profile.vue`、`about/nested/deep.vue` 被过滤）—— README 的「页面组件判定规则」写明该约定，**行为与文档一致**。
- 全局缓存**都已挂上限**：`fileContentCache` 100、`routesCacheStore` 10、`regexCache` 50，无无界增长。
- `vite-plugin/types.ts` 的 `@default` 与 `utils/constants.ts` 的默认值**逐个一致**，没有双来源漂移（P5-6 新增 `injectTypes` 时按同一约定在两处登记）。
- `RouteObject.type?: 'single' | 'wrap'` 两侧都有读取点（`route-tree` 的 `processSingleRoute` 与 `route-transforms`），**不是死字段**。
- P4-4 把 `RouteObject.path` 改成可选后，判重**不会**把两个 `undefined` 误判成重复 —— `createBaseRoutes` 保证每条路由都带 `path`。**P4-4 未引入该副作用**。
