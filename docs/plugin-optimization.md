# plugin 子包优化建议

> 审查对象：`packages/plugin`（`@onoxm/vite-plugin-auto-router` v0.10.0）
> 审查范围：`src/` 全部源码（core / parser / utils / vite-plugin 四层）、`vite.config.ts`、`package.json`、`README.md` / `README.zh-CN.md`、`dist/` 构建产物
> 结论：整体质量良好——零依赖手写 tokenizer/parser、按 `projectRoot` 隔离的缓存、增量重建 + 虚拟模块 + `hotUpdate` HMR 的设计都成立，注释把「为什么」写得比较清楚。
>
> **当前状态（2026-09-13）**：P0 三条已修复并验证，见文末「已修复记录」；**P1 / P2 / P3 共 10 项待处理**，正文只保留待处理项。

## 待处理总览

| 级别 | 编号 | 问题                                            | 影响面                     |
| ---- | ---- | ----------------------------------------------- | -------------------------- |
| P1   | 4    | 日志双重前缀                                    | 输出可读性                 |
| P1   | 5    | lazy 导入可能是裸模块说明符                     | 特定目录布局下解析失败     |
| P1   | 6    | `replaceVariableReferences` 命中字符串字面量    | 单字符变量名时改坏字符串   |
| P1   | 7    | `getRawPathFromConfig` 剥前缀不安全             | 目录名互为前缀时路径错乱   |
| P2   | 8    | 模板正则缓存的 key 是超长 join 串               | 每次格式化都有大字符串开销 |
| P2   | 9    | `LruMap` 淘汰 O(n) 且同毫秒并列                 | 高频写入下开销与不确定性   |
| P2   | 10   | `scanTopLevel` 循环内 `slice(pos)` 复制剩余整串 | 大文件 O(n²) 内存分配      |
| P3   | 1–9  | 可维护性 / 工程化 / 文档一致性若干              | 见文末 P3 表格             |

---

## P1-4 日志双重前缀

**现象**

`ensure-virtual-types.ts:71` 的告警消息自带插件名前缀：

```ts
warn(
  `[onoxm-auto-router] Failed to inject virtual module types into vite-env.d.ts: ${(err as Error).message}`
)
```

而 `logger.ts:32` 的 `formatMessage` 又会再拼一次：

```ts
let result = `[onoxm-auto-router] ${prefix}: ${message}`
```

实际输出为：

```
[onoxm-auto-router] WARN: [onoxm-auto-router] Failed to inject virtual module types into vite-env.d.ts: ...
```

**建议**

去掉 `ensure-virtual-types.ts` 消息里的手写前缀，前缀职责统一由 `logger.ts` 承担（其文件头注释已声明「唯一维护点」）。可顺手在 `formatMessage` 里加一层防御：若 `message` 已以 `[onoxm-auto-router]` 开头则不再重复拼接。

> 顺带：`core/generate-routes-file.ts:54` 的 `[onoxm-auto-router] Pages directory not found` 也是同类手写前缀，同样处理。

---

## P1-5 lazy 导入可能是裸模块说明符

**现象**

同一个文件里两种写法并存：

```ts
// packages/plugin/src/core/templates.ts:44,54 —— 补了 './'
import: `import ${componentName} from './${relativePath}'`,
```

```ts
// packages/plugin/src/core/templates.ts:46 —— React.lazy，裸写法
lazy: `const ${componentName} = lazy(() => import('${relativePath}'))`,
// packages/plugin/src/core/templates.ts:56 —— Vue 异步组件，裸写法
lazyComponent: `() => import('${relativePath}')`
```

```ts
// packages/plugin/src/core/generator.ts:257 —— React Router lazy 模式，裸写法
;`() => import('${cached.path}').then(m => ({ Component: m.default }))`
```

`relativePath` / `cached.path` 来自 `scanner.ts:417-419`：

```ts
const relativeTargetPath = normalizePathWithWindows(
  getRelativePath(ctx.targetPath, filePath)
)
```

即 `path.relative(dirname(routesPath), file)`。**当 `pagesDir` 落在 `src/router` 之下**（例如 `pagesDir: './src/router/pages'`）时结果为 `pages/foo.tsx`，不带 `./`。

**影响**

`import('pages/foo.tsx')` 会被 Vite 当成裸模块（node_modules 包名）解析，dev 下报 "Failed to resolve import"，build 直接失败。默认 `pagesDir: './src/pages'` 时 `path.relative('src/router', 'src/pages/x.tsx')` 恰好是 `../pages/x.tsx`，所以日常用例掩盖了这个问题。

**建议**

在 `utils/path.ts` 增加一个统一的说明符规范化函数，三处调用点全部改用它：

```ts
/** 相对路径 → 合法模块说明符：不以 . / 开头时补 './' */
export const toRelativeSpecifier = (p: string): string =>
  p.startsWith('.') || p.startsWith('/') ? p : `./${p}`
```

---

## P1-6 `replaceVariableReferences` 会在字符串字面量内替换

**现象**

`scanWithState`（`utils/scan-state.ts:153-305`）在字符串内部**逐字符**回调：

```ts
if (inString) {
  callback(ch, pos, state, src)   // ← 字符串内部也回调
  ...
}
```

但 `inString` 只是循环里的局部变量（`scan-state.ts:160`），**没有进入 `ScannerState`**（`scan-state.ts:17-28`，只有 brace / paren / bracket 深度等字段），回调方无法区分「代码里的标识符」和「字符串里的文本」。

`replaceVariableReferences`（`core/scanner.ts:289-330`）恰好只判断 `word === oldName`，于是当某个顶层定义名是单字符时（`const a = ...`），字符串里的同名 `a` 会被一起改写。

**影响**

配置里写成 `title: 'a b a'` 而顶层又恰好定义了名为 `a` 的变量时，生成的路由代码字符串内容被静默改错。属于「不常见但很难排查」的正确性问题。

**建议**

把 `inString` 提升为 `ScannerState` 的字段，并在字面量内部时保持原值输出：

```ts
// ScannerState 增加
inString: '"' | "'" | '`' | null
```

回调侧：

```ts
scanWithState(source, (token, pos, state, src) => {
  if (state.inString) {
    result += token
    return
  }
  // ...原有逻辑
})
```

> 现成参考：同一文件里 `scanBracketDepthBackward` 用的 `SimpleBracketState`（`scan-state.ts:30-35`）**已经带了 `inString` 字段**，并在 `:329-343` 用它跳过字符串内部的引号。修复可直接照搬这套写法，不必新设计。

---

## P1-7 `getRawPathFromConfig` 剥离目录前缀不安全

**现象**

```ts
// packages/plugin/src/core/route-paths.ts:126
const dirPath = getDirname(configPath).replace(pagesDir, '')
```

```ts
// packages/plugin/src/core/route-paths.ts:135（回退分支）
configPath.replace(pagesDir, '').replace(`/index${fallbackExt}`, '') || '/'
```

`String.prototype.replace(string, ...)` 只替换**首次出现**且不做边界校验。

**影响**

`pagesDir = '/pages'` 遇到 `/pages-old/user` 这类目录名时会被误截成 `-old/user`，路由路径错乱。任何「目标目录名是另一个目录名前缀」的布局都会踩到。

**建议**

改用 `path.relative` + 前缀边界校验，或至少保证只在路径段边界处剥离：

```ts
const rel = path.relative(pagesDir, dirPath) // 目录段语义，不会做子串匹配
```

---

## P2-8 模板占位符正则缓存的 key 是超长 join 串

**现象**

```ts
// packages/plugin/src/core/template-formatter.ts:35-37
function buildRegexKey(keys: string[]): string {
  return keys.join('|')
}
```

`keys` 是**全部路由 key + 全部函数 key**（`:40` 的 `buildRegexKey(keys)` 接收 `sorted.map(r => r.original)`）。每次格式化都要构造一个几十 KB 的字符串去查 `LruMap`；miss 时还要 `new RegExp` 编译一个巨型 alternation。

**影响**

`get` 时的大字符串拼接与哈希是每次生成的固定开销；缓存上限 50 条时，key 本身的内存占用也相当可观。

**建议**

key 改为「长度 + 轻量哈希」，命中率不变而开销骤降：

```ts
const buildRegexKey = (keys: string[]): string =>
  `${keys.length}:${keys.join('').length}:${hash(keys)}`
```

---

## P2-9 `LruMap` 淘汰是 O(n)，且同毫秒并列

**现象**

```ts
// packages/plugin/src/utils/lru-map.ts:37-52
set(key: K, value: V): void {
  if (this.store.size >= this.maxSize && !this.store.has(key)) {
    let oldestKey: K | undefined
    let oldestTime = Infinity
    for (const [k, entry] of this.store) {   // ← 满时全量扫描
      if (entry.timestamp < oldestTime) { oldestTime = entry.timestamp; oldestKey = k }
    }
    ...
  }
  this.store.set(key, { value, timestamp: Date.now() })
}
```

`Date.now()` 在同一毫秒内写入的条目时间戳相同，淘汰顺序不确定（文件头注释也承认了这点）。

**建议**

用 `Map` 的插入序实现真 LRU，`get` 命中时 delete + set 移到尾部，`set` 满时删 `keys().next().value`——淘汰变 O(1)，且不依赖时钟。`routes-cache` / `files` / `template-formatter` 三处调用方接口不变。

---

## P2-10 `scanTopLevel` 循环内的 `src.slice(pos).startsWith(...)`

**现象**

```ts
// packages/plugin/src/parser/top-level-scanner.ts:347-351
const keywordLen = src.slice(pos).startsWith('const')
  ? 5
  : src.slice(pos).startsWith('let')
    ? 3
    : 3
```

```ts
// packages/plugin/src/parser/top-level-scanner.ts:415
const keywordLen = src.slice(pos).startsWith('function') ? 8 : 5
```

`src.slice(pos)` 每命中一个 `const` / `let` / `var` / `function` / `class` 都会**复制一次剩余整串**。

**影响**

大配置文件下退化成 O(n²) 的字符串分配，GC 压力明显。

**建议**

`String.prototype.startsWith` 支持起始偏移，零拷贝：

```ts
const keywordLen = src.startsWith('const', pos)
  ? 5
  : src.startsWith('let', pos)
    ? 3
    : 3
const keywordLen = src.startsWith('function', pos) ? 8 : 5
```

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

| 编号 | 问题                                                                          | 改动                                                                                                                                  | 验证                                                        |
| ---- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| P0-1 | 类型声明链断裂（dts `include` 只列入口，`dist/src/{core,parser,utils}` 全缺） | `vite.config.ts` 的 dts `include` 补 `src/core/**` / `src/parser/**` / `src/utils/**`                                                 | 47 处相对引用、0 处悬空；`.d.ts` 9 → 37 个；消费端 tsc 通过 |
| P0-2 | `peerDependencies` 根本没声明，版本约束全失效                                 | `package.json` 补 `peerDependencies`（`vite` 必需，`react-router`/`vue-router` 可选），清理 `peerDependenciesMeta` 里非法的 `version` | `exports` / `main` / `module` / `types` 指向文件全部存在    |
| P0-3 | `.d.ts` 内联 `import('rolldown')`，严格消费端 TS2307                          | `createPlugin.ts` 返回值 `satisfies Plugin` → 显式 `const plugin: Plugin`                                                             | 消费端 tsc 错误数 4 → 0；单测 32 文件 / 478 用例全绿        |

**体积代价（P0-1 实测）**：`dist` 未压缩 53.9 KB → 74.1 KB，**+20.2 KB 全部来自 `.d.ts`（9 → 37 个）**，JS 产物一字节未变（49.5 KB，运行时零成本）。npm tarball 经 gzip 后实际下载增量约 **8.3 KB**。

**可迁移结论**

1. **`satisfies T` 只做校验、不改变推导结果。** 想让声明产物出现 `T` 而不是展开后的字面量类型，必须写**显式类型注解**。P0-3 就是误以为「已经 `satisfies Plugin` 所以没问题」而踩的。
2. **判断内联 import 是否安全看「解析基准」。** `import('rolldown')` 写在插件自己的 `.d.ts` 里 → 由本包依赖解析（没声明就失败）；写成 `import('vite').Plugin` → 由 vite 自己的 node_modules 解析。把类型收敛到 `Plugin` 从而同时兼容 vite 6/7 消费端。
3. **`peerDependenciesMeta` 只认 `optional`**，写 `version` 是无效字段（版本范围必须写在 `peerDependencies`）。
4. **`.d.ts` 里任何相对 `import` / `export ... from` 都必须能在产物中找到对应文件**——TS 会递归解析到叶子，与「用户会不会 import 它」无关。

---

## 附录：单文件打包（`bundleTypes`）方案评估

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

## 建议处理顺序

1. **P1-4、P1-5**——日志与模块说明符，都是小改动、低风险。
2. **P1-6、P1-7**——边界正确性，建议各自补一个回归用例（`packages/test/__tests__/`）。
3. **P2 三条**——纯性能，可合并为一次「缓存与扫描器优化」提交。
4. **P3**——随手清理，其中循环依赖与 `rimraf` 可以顺手在 P1 提交里带上。
5. **单文件打包**——已评估并决定暂不采用，理由见附录；注意不要按 `rollupTypes: true` 去改（该选项名在 vite-plugin-dts v5 已失效，现名为 `bundleTypes`）。
