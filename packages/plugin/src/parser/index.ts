/**
 * 轻量配置文件解析器（零依赖）
 * @description 手写 tokenizer + 递归下降解析器，精确提取 export default 后的配置对象
 *              支持：纯对象字面量、defineConfig() 包装、函数属性、嵌套对象、数组
 *              不执行用户代码，不依赖 babel
 */

// 重新导出子模块中的函数（仅导出被外部使用的函数）
export { findMatchingBracket, readIdentifier, skipSpaces } from './tokenizer'
export type { ImportInfo, TopLevelScan } from './top-level-scanner'
export {
  hasDefaultExportInContent,
  parseConfigContent,
  parseObjectExpression,
  type ParsedConfigResult
} from './config-parser'
