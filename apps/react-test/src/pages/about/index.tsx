// 回归夹具：源码里带引号的正则字面量必须被整体跳过 —— 正则内部的 `"` 不是字符串定界符。
// 若扫描器把它当定界符，会从第 3 个引号起吞掉下面的 `export default`，本页就被
// hasDefaultExport 预检剔除（`packages/test/__tests__/core/gen-react-routes.test.ts` 断言本页仍在产物里）。
const IMPORT_SOURCE_RE = /(?:from|import)\s*"(\/[^"]+)"/g

export default () => {
  const sourceCount = [...'import "/a"'.matchAll(IMPORT_SOURCE_RE)].length
  return <h1>this is about index page ({sourceCount})</h1>
}
