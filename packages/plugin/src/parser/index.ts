/**
 * 轻量配置文件解析器（零依赖）
 * @description 手写 tokenizer + 递归下降解析器，精确提取 export default 后的配置对象
 *              支持：纯对象字面量、defineConfig() 包装、函数属性、嵌套对象、数组
 *              不执行用户代码，不依赖 babel
 */

// 只导出**确有消费方**的符号。P4-10 之后生产代码一律直引子模块
// （见 utils/helpers.ts 与 utils/minify-function.ts 顶部的注释），这个 barrel 的消费方
// 只剩 packages/test 的 parser 用例；原先再导出的
// findMatchingBracket / readIdentifier / skipSpaces / ImportInfo / TopLevelScan
// 在生产与测试里都没有从本文件导入过 —— 属死导出面，已删除。
export {
  hasDefaultExportInContent,
  parseConfigContent,
  parseObjectExpression,
  type ParsedConfigResult
} from './config-parser'
