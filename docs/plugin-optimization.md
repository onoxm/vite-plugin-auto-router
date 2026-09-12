# plugin 子包优化建议

> 审查对象：`packages/plugin`（`@onoxm/vite-plugin-auto-router` v0.10.0）
> 审查范围：`src/` 全部源码（core / parser / utils / vite-plugin 四层）、`vite.config.ts`、`package.json`、`README.md`、`dist/` 构建产物
> 结论：整体质量良好——零依赖手写 tokenizer/parser、按 `projectRoot` 隔离的缓存、增量重建 + 虚拟模块 + `hotUpdate` HMR 的设计都成立，注释把「为什么」写得比较清楚。下列问题按影响面排序，**P0 会影响发布后的消费端，建议优先处理**。

## 优先级总览

| 级别 | 编号 | 问题                                                 | 影响面                     |
| ---- | ---- | ---------------------------------------------------- | -------------------------- |
| P0   | 1    | 类型声明链断裂（dts `include` 漏 core/parser/utils） | 消费端 TS 报错 / 类型退化  |
| P0   | 2    | `peerDependencies` 根本没声明                        | 依赖缺失、版本范围不生效   |
| P1   | 3    | 日志双重前缀                                         | 输出可读性                 |
| P1   | 4    | lazy 导入可能是裸模块说明符                          | 特定目录布局下解析失败     |
| P1   | 5    | `replaceVariableReferences` 命中字符串字面量         | 单字符变量名时改坏字符串   |
| P1   | 6    | `getRawPathFromConfig` 剥前缀不安全                  | 目录名互为前缀时路径错乱   |
| P2   | 7    | 模板正则缓存的 key 是超长 join 串                    | 每次格式化都有大字符串开销 |
| P2   | 8    | `LruMap` 淘汰 O(n) 且同毫秒并列                      | 高频写入下开销与不确定性   |
| P2   | 9    | `scanTopLevel` 循环内 `slice(pos)` 复制剩余整串      | 大文件 O(n²) 内存分配      |
| P3   | —    | 可维护性 / 工程化 / 文档一致性若干                   | 见文末                     |

---

## P0-1 类型声明链断裂

**现象**

`vite.config.ts` 的 `dts.include` 只列了 5 个入口：

```ts
// packages/plugin/vite.config.ts:142-148
include: [
  'src/index.ts',
  'src/react.ts',
  'src/vue.ts',
  'src/virtual.d.ts',
  'src/vite-plugin/**/*.ts'
]
```

因此 `dist/src/core/`、`dist/src/parser/`、`dist/src/utils/` 三个目录**不存在**，但产出的 `.d.ts` 里有多处悬空引用：

```
dist/src/vite-plugin/index.d.ts:3        export { clearRoutesCache } from '../core/routes-cache';
dist/src/vite-plugin/hmr-controller.d.ts:1  import { GenerateRoutesTemplateParams } from '../core/generate-routes-file';
dist/src/vite-plugin/types.d.ts:1        import { LogMode } from '../utils';
```

**影响**

- 消费端若 `skipLibCheck: false`（严格项目常见配置），直接 `TS2307: Cannot find module '../core/routes-cache'`。
- Vite 脚手架默认 `skipLibCheck: true` 时不报错，但 `clearRoutesCache` 等从 `../core` 重导出的符号类型会退化成 `any`。
- `dist/src/vite-plugin/index.d.ts` 是 `.` 与 `./react` / `./vue` 入口 `types` 条件的上游，影响面覆盖全部入口。

**建议**

二选一：

```ts
// 方案 A：补齐 include
include: [
  'src/index.ts',
  'src/react.ts',
  'src/vue.ts',
  'src/virtual.d.ts',
  'src/vite-plugin/**/*.ts',
  'src/core/**/*.ts',
  'src/parser/**/*.ts',
  'src/utils/**/*.ts'
]
```

```ts
// 方案 B：打成单文件声明（推荐，产物更干净）
dts({ rollupTypes: true /* ... */ })
```

注意方案 B 会让 `stripNonOptionDtsComments()` 的「按文件正则判断是否保留 JSDoc」逻辑失效，需要一并调整（见 P3-4）。

---

## P0-2 `peerDependencies` 根本没声明

**现象**

`packages/plugin/package.json:53-65` 只有 `peerDependenciesMeta`，**没有 `peerDependencies` 字段**：

```json
"peerDependenciesMeta": {
  "vue-router": { "version": "^4.0.0", "optional": true },
  "react-router": { "version": "^7.0.0", "optional": true },
  "vite": { "version": "^6.0.0 || ^7.0.0 || ^8.0.0" }
}
```

且 `version` **不是 `peerDependenciesMeta` 的合法字段**（该项只认 `optional`），因此这三条版本约束全部无效。

而产物 `dist/core-*.js` 里确实有 `import { normalizePath } from "vite"`——`vite` 是硬运行时依赖（`vite.config.ts:118` 的 `external: [/^vite$/]` 只声明了「不打包」，没有声明「由谁提供」）。

**影响**

包管理器无法校验宿主环境：用户没装 vite 也能装上插件，报错发生在运行时而非安装时；`react-router` / `vue-router` / `vite` 的版本兼容范围完全丢失。

**建议**

```json
"peerDependencies": {
  "vite": "^6.0.0 || ^7.0.0 || ^8.0.0",
  "react-router": "^7.0.0",
  "vue-router": "^4.0.0"
},
"peerDependenciesMeta": {
  "react-router": { "optional": true },
  "vue-router": { "optional": true }
}
```

`vite` 保持必需，`react-router` / `vue-router` 保持可选（框架子入口按需引入）。

---

## P1-3 日志双重前缀

**现象**

`ensure-virtual-types.ts:70-72` 的告警消息自带插件名前缀：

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

---

## P1-4 lazy 导入可能是裸模块说明符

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

## P1-5 `replaceVariableReferences` 会在字符串字面量内替换

**现象**

`scanWithState`（`utils/scan-state.ts:153-179`）在字符串内部**逐字符**回调：

```ts
if (inString) {
  callback(ch, pos, state, src)   // ← 字符串内部也回调
  ...
}
```

但 `inString` 只是循环里的局部变量（`scan-state.ts:160`），**没有进入 `ScannerState`**（`scan-state.ts:17-28`），回调方无法区分「代码里的标识符」和「字符串里的文本」。

`replaceVariableReferences`（`core/scanner.ts:289-330`）恰好只判断 `word === oldName`，于是当某个顶层定义名是单字符时（`const a = ...`），字符串里的同名 `a` 会被一起改写。

**影响**

配置里写成 `title: 'a b a'` 而顶层又恰好定义了名为 `a` 的变量时，生成的路由代码字符串内容被静默改错。属于「不常见但很难排查」的正确性问题。

**建议**

把 `inString` 提升为 `ScannerState` 的字段（`scan-state.ts:17-28`），并在字面量内部时保持原值输出：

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

---

## P1-6 `getRawPathFromConfig` 剥离目录前缀不安全

**现象**

```ts
// packages/plugin/src/core/route-paths.ts:126
const dirPath = getDirname(configPath).replace(pagesDir, '')
```

```ts
// packages/plugin/src/core/route-paths.ts:135（回退分支）
configPath.replace(pagesDir, '').replace(`/index${fallbackExt}`, '')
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

## P2-7 模板占位符正则缓存的 key 是超长 join 串

**现象**

```ts
// packages/plugin/src/core/template-formatter.ts:35-37
function buildRegexKey(keys: string[]): string {
  return keys.join('|')
}
```

`keys` 是**全部路由 key + 全部函数 key**（`:96` 传入 `sorted.map(r => r.original)`）。每次格式化都要构造一个几十 KB 的字符串去查 `LruMap`；miss 时还要 `new RegExp` 编译一个巨型 alternation（`:55`）。

**影响**

`get` 时的大字符串拼接与哈希是每次生成的固定开销；缓存上限 50 条时，key 本身的内存占用也相当可观。

**建议**

key 改为「长度 + 轻量哈希」，命中率不变而开销骤降：

```ts
const buildRegexKey = (keys: string[]): string =>
  `${keys.length}:${keys.join('').length}:${hash(keys)}`
```

---

## P2-8 `LruMap` 淘汰是 O(n)，且同毫秒并列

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

## P2-9 `scanTopLevel` 循环内的 `src.slice(pos).startsWith(...)`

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

| #   | 位置                                                       | 问题                                                                                                                                                                        | 建议                                                                  |
| --- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | `utils/minify-function.ts:1` ← `../parser`                 | 循环依赖：`minify-function` 经 parser barrel 引 tokenizer，而 `parser/object-parser.ts:2` 又反手引 `../utils/minify-function`                                               | 让 `minify-function` 直接引 `../parser/tokenizer`，断开 barrel 中介环 |
| 2   | `vite-plugin/createPlugin.ts:40`                           | `let devServer: any`                                                                                                                                                        | 改为 `ViteDevServer`（`vite` 已在 devDependencies 中）                |
| 3   | `hmr-controller.ts:19-22` vs `framework-adapters.ts:69,87` | `HMR_COMPONENT_EXTS` 与 adapter 的 `componentExts` 是同一份信息的两个来源，改一处漏一处                                                                                     | 由 adapter 单一提供，HMR 控制器从 adapter 取                          |
| 4   | `vite.config.ts:20-103`                                    | 160 行 dts 后处理（`collectDtsFiles` / `stripComments` / `normalizeDts`）内联在构建配置里；`stripComments` 不识别正则字面量，`.d.ts` 中出现含引号的正则会误吞（当前风险低） | 抽到 `scripts/` 下的独立模块，并补正则字面量处理                      |
| 5   | `package.json:44,48`                                       | `build: "rimraf dist && vite build"`，但 Vite lib 模式默认 `emptyOutDir` 已清空输出目录                                                                                     | 去掉 `rimraf` 依赖与前置命令                                          |
| 6   | `parser/object-parser.ts:165,278`                          | `ProcessElementResult.isEmpty` 声明并赋值，但全仓库从未被读取                                                                                                               | 删除该字段                                                            |
| 7   | `package.json:23-39`                                       | `exports` 里 `types` 条件排在 `import` 之后（TS 建议 `types` 优先）；缺 `default`；包级还缺 `sideEffects: false` / `repository` / `engines`                                 | 调整条件顺序并补齐字段                                                |
| 8   | `README.md:148,220,435,507`                                | `import Pages404 from './pages/404.tsx'`——路由文件位于 `src/router/autoRouter.tsx`，相对 import 应为 `../pages/404.tsx`                                                     | 修正示例路径（React 与 Vue 各两处）                                   |
| 9   | `README.md:155,227,441,513`                                | 示例里的 `PageConfig` 是 `Omit<RouteObject, 'Component' \| 'element' \| 'children'>`，漏了 `'lazy'`（实际源码 `templates.ts:14` 已包含，hydrate 章节的示例是对的）          | 同步补上 `'lazy'`                                                     |

---

## 建议的修复顺序

1. **P0-2**（`package.json` 加 `peerDependencies`）——改动最小，立刻让依赖声明自洽。
2. **P0-1**（`vite.config.ts` 的 dts `include` 或 `rollupTypes`）——发布产物类型可用。
3. **P1-3、P1-4**——日志与模块说明符，都是小改动、低风险。
4. **P1-5、P1-6**——边界正确性，建议各自补一个回归用例（`packages/test/__tests__/`）。
5. **P2 三条**——纯性能，可合并为一次「缓存与扫描器优化」提交。
6. **P3**——随手清理，其中循环依赖与 `rimraf` 可以顺手在 P0/P1 提交里带上。
