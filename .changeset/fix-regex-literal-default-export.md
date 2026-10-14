---
'@onoxm/vite-plugin-auto-router': patch
---

- 修复：页面源码里出现**带引号的正则字面量**（如 `/(?:from|import)\s*"(\/[^"]+)"/g`）时，该页面会被整体跳过。
  - 根因：组件默认导出预检 `hasDefaultExportInContent` 只跳过字符串与模板字面量、不识别正则字面量。正则内部的三个 `"` 被当成字符串定界符，从第 3 个引号起的「字符串」会一路吞掉紧随其后的 `export default`，该文件因此被判为「无默认导出」并从组件列表剔除，产物里再也看不到这个页面。（受影响的是读组件内容的路径：React 应用走 `checkComponentExists` 预检；Vue 的组件过滤只看文件名，不受影响。）
  - 修复：字符级扫描层新增 `skipRegexLiteral`，按「前一个有效记号」判据整体跳过一个正则字面量 —— 前面是运算符 / 分隔符 / 开括号，或 `return`、`typeof` 这类关键词之后才算正则开始；标识符、数字、`)`、`]` 之后按除号处理，`<` 之后同样按除号处理（否则 JSX 的 `</div>` 会被当成正则），`>` 只在构成箭头 `=>` 时才算（`() => /re/.test(x)`）。`hasDefaultExportInContent` 据此跳过正则，字符串扫描不再被正则里的引号带偏。

- 同一类盲区一并收敛到 `skipRegexLiteral`（同一个根因，只是落在别的扫描路径上）：
  - `findMatchingBracket`：正则里的 `{}` `()` `[]` 会被当成配对字符、正则里的引号会停住字符串扫描，导致配对失败返回 -1；对象字面量、JSX 的 `{ expr }`、`minifyFunctionSource` 都走这个函数，一并受益。
  - `readAnyExpression`：正则里的 `,` `;` 曾被当成表达式终止符（`() => await /a,b/` 会被截成 `/a`），箭头函数体取值随之错位。
  - `scanTopLevel` 主循环：正则里的引号会被当成字符串定界符，而它找不到闭合引号时会直接 `break`，其后的 `export default` 与顶层声明再也扫不到。
  - `parseArrowBody` 的兜底循环与 `parseAnyValue`：前者漏跳正则会越界扫过对象末尾，后者原先没有「正则字面量」这一取值分支 —— 结果都是**整个 config 解析失败并被静默丢弃**（`parseConfigContent` 返回 null，连 warning 都没有）。现在正则值以源码片段形式原样输出（如 `pattern: /[{]"/g`），`() => /re/.test(x)` 这类箭头表达式体也能正常取值。
  - `scanStringAware`（`minifyFunctionSource` 压缩链路的逐字符扫描）：新增 `'/'` 扫描上下文，正则整体按「内容」透传 —— 此前 `() => /a  b/.test(x)` 会被压成 `/a b/`（匹配两个空格的正则换成了另一个正则），正则内部的 `{}` `()` 也不再被当成代码结构参与压缩与补分号判断。
