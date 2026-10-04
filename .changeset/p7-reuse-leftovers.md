---
'@onoxm/vite-plugin-auto-router': patch
---

内部重构：收敛七处重复实现，**对外行为不变**。

- **单字符空白判定改为单一来源**：此前散在 4 个文件、5 处内联正则（`core/scanner.ts`、`parser/tokenizer.ts` 的 `WHITESPACE` 常量、`utils/minify-function.ts` 两处、`scripts/dts-postprocess.ts`），现统一走 `utils/string-scanner.ts` 的 `isWhitespaceChar`，语义与 `\s` 完全一致（含 Unicode 空白，未收窄行为）。`\s+` 这类「连续空白」模式不属于同一件事，保持原样。
- **组件占位 key 的拼装收敛为 `makeComponentKey()`**：该格式是跨模块隐式契约（模板替换正则的 `\b` 边界判定与预览的查表都依赖它），此前在扫描器里手写三处，改格式只能靠全局搜索。
- **`template-formatter.ts` 的两个框架包装合并为一个工厂**：React / Vue 两个导出原先除注入点外逐字相同。
- **`config-parser.ts` 的取值解析只留共同那一步**：`defineConfig({...})` 的两种出现位置（`export default` 与变量初始化）原先各写一份「取首个实参对象字面量」，现共用 `parseCallObjectArgument()`；两处其余分支本就不同，未强行合并以免放宽语义。同时 `TopLevelScan` 的空值构造收敛为 `createEmptyTopLevelScan()`（接口加字段会直接编译失败，不再需要记得改两处）。
- **`globMulti` 的分组 key 只取一次**：原先在预处理、结果初始化、文件分组循环里算三遍 `Object.keys(groups)`。按既有口径，此处只按「去掉重复调用」的可读性理由做，**不声称性能收益**。
- **扫描器的组件阶段与配置阶段合并为一份骨架**：两处原先各写一遍「缓存命中即恢复 → `Promise.all` 并行 stat/读取 → 串行处理并复核 mtime」；现抽出 `forEachFileIncremental()`，两道增量闸的判据（`canReuseFromCache` / `canReuseByMtime`）各只有一处实现。串行顺序与闸门语义逐字保持 —— 组件名唯一化后缀的归属依赖处理顺序。
- **配置里的函数 / CodeFragment 由两趟处理合并为一趟**：`replaceTopLevelRefsInContent`（改名）与 `helpers.formatFunction`（占位 key + 缓存源码）合并为 `core/scanner.ts` 的 `formatFunction(filePath, content, cachedFunctions, nameMap?)`，`utils/helpers` 的旧实现与 barrel 导出删除。顺带去掉了改名路径上随后补的那次冗余压缩：实测全量生成的 `minifyFunctionSource` 调用由 **28 次降到 24 次**（该 pass 只影响首次 dev/build；HMR 增量路径为 0 次）。
