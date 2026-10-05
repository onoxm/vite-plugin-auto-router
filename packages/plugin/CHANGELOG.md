# @onoxm/vite-plugin-auto-router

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
