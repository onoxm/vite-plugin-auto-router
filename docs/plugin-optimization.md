# plugin 子包优化建议

> 审查对象：`packages/plugin`（`@onoxm/vite-plugin-auto-router` v0.10.0）
> 审查范围：`src/` 全部源码（core / parser / utils / vite-plugin 四层）、`vite.config.ts`、`package.json`、`README.md` / `README.zh-CN.md`、`dist/` 构建产物
> 结论：整体质量良好——零依赖手写 tokenizer/parser、按 `projectRoot` 隔离的缓存、增量重建 + 虚拟模块 + `hotUpdate` HMR 的设计都成立，注释把「为什么」写得比较清楚。
>
> **当前状态（2026-09-13）**：P0 三条、P1-4 ~ P1-7、P2-9 / P2-10 已修复并验证，见文末「已修复记录」；P2-8 经基准实测判定为负优化，**不采纳**（见附录二）；**剩余待处理项只有 P3**。

## 待处理总览

| 级别 | 编号 | 问题                               | 影响面         |
| ---- | ---- | ---------------------------------- | -------------- |
| P3   | 1–9  | 可维护性 / 工程化 / 文档一致性若干 | 见下方 P3 表格 |

> P2 三条的处置：
>
> - **P2-9**（`LruMap` 淘汰 O(n) 且同毫秒并列）→ 已改为 Map 插入序真 LRU，淘汰 O(1)。
> - **P2-10**（`scanTopLevel` 循环内 `slice(pos)` 复制剩余整串）→ 已改为带偏移的 `startsWith`，零拷贝。
> - **P2-8**（正则缓存 key 改哈希）→ **不采纳**。实测在同规模下哈希比 `keys.join('|')` 慢，1200 个 key 时慢 **2.84 倍**，理由与数据见「附录二」。

---

## P3 可维护性与工程化

| #   | 位置                                                    | 问题                                                                                                                                                                                                      | 建议                                                                  |
| --- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | `utils/minify-function.ts:1` ← `../parser`              | 循环依赖：`minify-function` 经 parser barrel 引 tokenizer，而 `parser/object-parser.ts:2` 又反手引 `../utils/minify-function`                                                                             | 让 `minify-function` 直接引 `../parser/tokenizer`，断开 barrel 中介环 |
| 2   | `vite-plugin/createPlugin.ts:40`                        | `let devServer: any = null`                                                                                                                                                                               | 改为 `ViteDevServer`（`vite` 已是 peerDependency）                    |
| 3   | `hmr-controller.ts:19` vs `framework-adapters.ts:69,87` | `HMR_COMPONENT_EXTS`（`hmr-controller.ts:134` 使用）与 adapter 的 `componentExts` 是同一份信息的两个来源，改一处漏一处                                                                                    | 由 adapter 单一提供，HMR 控制器从 adapter 取                          |
| 4   | `vite.config.ts:20-103`                                 | 160 行 dts 后处理（`collectDtsFiles` / `stripComments` / `normalizeDts`）内联在构建配置里；`stripComments` 不识别正则字面量，`.d.ts` 中出现含引号的正则会误吞（当前风险低）                               | 抽到 `scripts/` 下的独立模块，并补正则字面量处理                      |
| 5   | `package.json:44,48`                                    | `build: "rimraf dist && vite build"`，但 Vite lib 模式默认 `emptyOutDir` 已清空输出目录                                                                                                                   | 去掉 `rimraf` 依赖与前置命令                                          |
| 6   | `parser/object-parser.ts:165,278`                       | `ProcessElementResult.isEmpty` 声明并赋值，但全仓库从未被读取                                                                                                                                             | 删除该字段                                                            |
| 7   | `package.json:23-39`                                    | `exports` 里 `types` 条件排在 `import` 之后（TS 建议 `types` 优先）；缺 `default`；包级还缺 `sideEffects: false` / `repository` / `engines`                                                               | 调整条件顺序并补齐字段                                                |
| 8   | `README.md` / `README.zh-CN.md` 各 4 处                 | 示例里的组件 import 用了 `./`：React 侧 `'./pages/404.tsx'`（两文件均 `:148,220`）、Vue 侧 `'./views/404.vue'`（`:435,507`）。路由文件位于 `src/router/`，相对 import 应为 `../`                          | React 改 `'../pages/404.tsx'`、Vue 改 `'../views/404.vue'`            |
| 9   | `README.md` / `README.zh-CN.md` 各 4 处                 | 示例里的 `PageConfig` 是 `Omit<RouteObject, 'Component' \| 'element' \| 'children'>`（`:155,227`；Vue 侧同构），漏了 `'lazy'`——实际源码 `templates.ts:14` 已包含，hydrate 章节（`:317` 附近）的示例是对的 | 同步补上 `'lazy'`                                                     |

---

## 已修复记录（2026-09-13）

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
- 关键前提：**当前 37 个 `.d.ts` 不是缺陷**（47 处相对引用、0 处悬空，已验证）。精确定量（2026-09-13）：从 4 个公开入口做可达性分析，**24 个文件（15.2 KB）是引用链必需**，13 个（9.7 KB，含 `templates` / `routes-builder` / `hmr-controller` 等）属于「按目录 glob」相对「精确闭包」的超额——用精确清单替代 glob 最多省 9.7 KB（gzip 后约 4 KB），代价是回到「漏配即静默断链」的 P0-1 失败模式，不值得。本方案解决的是观感，不是错误。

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

## 建议处理顺序

1. **P3**——随手清理（9 项），其中循环依赖与 `rimraf` 可合并为一次提交。
2. **单文件打包**——已评估并决定暂不采用，理由见附录一；注意不要按 `rollupTypes: true` 去改（该选项名在 vite-plugin-dts v5 已失效，现名为 `bundleTypes`）。
3. **正则缓存 key**——已评估并决定不采用哈希，理由见附录二；不要照着「换成长度 + 轻量哈希」去改。
