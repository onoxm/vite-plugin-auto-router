/**
 * 轻量配置文件解析器（零依赖）
 * @description 手写 tokenizer + 递归下降解析器，精确提取 export default 后的配置对象
 *              支持：纯对象字面量、defineConfig() 包装、函数属性、嵌套对象、数组
 *              不执行用户代码，不依赖 babel
 */
import fs from 'node:fs'
import { isCodeFragment } from '../utils/code-fragment'
import {
  captureFunctionSource,
  parseAnyValue,
  parseObjectLiteral
} from './object-parser'
import { readIdentifier, skipSpaces } from './tokenizer'
import { scanTopLevel } from './top-level-scanner'

// 重新导出子模块中的函数（仅导出被外部使用的函数）
export { findMatchingBracket, readIdentifier, skipSpaces } from './tokenizer'
export type { ImportInfo, TopLevelScan } from './top-level-scanner'

// ============================================================
// 核心：解析配置对象
// ============================================================

function parseConfigContentInternal(src: string): {
  value: Record<string, unknown> | null
  scan: ReturnType<typeof scanTopLevel>
} {
  if (!src || !src.trim()) {
    return {
      value: null,
      scan: {
        exportDefaultPos: -1,
        topLevelVars: new Map(),
        exportDefaultRefName: null,
        imports: new Map()
      }
    }
  }
  const scan = scanTopLevel(src)
  if (scan.exportDefaultPos < 0) return { value: null, scan }
  let pos = scan.exportDefaultPos

  // Pattern 1: export default { ... }
  pos = skipSpaces(src, pos)
  if (src[pos] === '{') {
    const obj = parseObjectLiteral(src, pos)
    if (obj) return { value: obj.value, scan }
  }

  // Pattern 2: export default <identifier>
  //   - ident points to object literal or defineConfig({...})
  //   - ident(...) means defineConfig-like call
  const resolveValueFromVarPos = (
    varPos: number
  ): { value: Record<string, unknown>; scan: typeof scan } | null => {
    const obj = parseAnyValue(src, varPos)
    if (
      obj &&
      typeof obj.value === 'object' &&
      obj.value !== null &&
      !Array.isArray(obj.value) &&
      !isCodeFragment(obj.value)
    ) {
      return { value: obj.value as Record<string, unknown>, scan }
    }
    // 如果变量 init 是 defineConfig({...}) 调用，手动解析
    const initIdent = readIdentifier(src, varPos)
    if (initIdent) {
      const after = skipSpaces(src, initIdent.end)
      if (src[after] === '(') {
        const innerArg = skipSpaces(src, after + 1)
        if (src[innerArg] === '{') {
          const innerObj = parseObjectLiteral(src, innerArg)
          if (innerObj) return { value: innerObj.value, scan }
        }
      }
    }
    return null
  }

  pos = skipSpaces(src, pos)
  const ident = readIdentifier(src, pos)
  if (ident) {
    const afterIdent = skipSpaces(src, ident.end)
    if (src[afterIdent] === '(') {
      // Case A: export default defineConfig({ ... }) 或 defineConfig(ident)
      const argStart = skipSpaces(src, afterIdent + 1)
      if (src[argStart] === '{') {
        const obj = parseObjectLiteral(src, argStart)
        if (obj) return { value: obj.value, scan }
      }
      const argIdent = readIdentifier(src, argStart)
      if (argIdent) {
        const varPos = scan.topLevelVars.get(argIdent.name)
        if (varPos !== undefined) {
          const resolved = resolveValueFromVarPos(varPos)
          if (resolved) return resolved
        }
      }
      return { value: null, scan }
    }
    // Case B: export default <varName> - 纯标识符，查顶层变量
    const varPos = scan.topLevelVars.get(ident.name)
    if (varPos !== undefined) {
      const resolved = resolveValueFromVarPos(varPos)
      if (resolved) return resolved
    }
    return { value: null, scan }
  }

  // Pattern 3: export default () => ({ ... }) 或箭头函数块体 return { ... }
  pos = skipSpaces(src, scan.exportDefaultPos)
  const fnCap = captureFunctionSource(src, pos)
  if (fnCap) {
    const fnSrc = fnCap.source
    const retIdx = fnSrc.indexOf('return')
    if (retIdx >= 0) {
      const afterReturn = skipSpaces(fnSrc, retIdx + 6)
      if (fnSrc[afterReturn] === '{') {
        const obj = parseObjectLiteral(fnSrc, afterReturn)
        if (obj) return { value: obj.value, scan }
      }
      if (fnSrc[afterReturn] === '(') {
        const inner = skipSpaces(fnSrc, afterReturn + 1)
        if (fnSrc[inner] === '{') {
          const obj = parseObjectLiteral(fnSrc, inner)
          if (obj) return { value: obj.value, scan }
        }
      }
    }
    // () => ({...}) 或 () => {...} 形式
    let p = fnSrc.indexOf('=>')
    if (p >= 0) {
      p = skipSpaces(fnSrc, p + 2)
      if (fnSrc[p] === '(') {
        const inner = skipSpaces(fnSrc, p + 1)
        if (fnSrc[inner] === '{') {
          const obj = parseObjectLiteral(fnSrc, inner)
          if (obj) return { value: obj.value, scan }
        }
      }
      if (fnSrc[p] === '{') {
        const obj = parseObjectLiteral(fnSrc, p)
        if (obj) return { value: obj.value, scan }
      }
    }
  }

  return { value: null, scan }
}

// ============================================================
// 公开 API
// ============================================================

/**
 * 轻量级检测：源代码中是否包含 export default
 * - 跳过注释（//... 和 /* ... *\/）
 * - 跳过字符串字面量（'...' "..." `...`）
 * - 不创建 Map/Set/识别 import（比 scanTopLevel 更轻）
 * 用于组件文件的快速预检
 */
export function hasDefaultExportInContent(content: string): boolean {
  if (!content || !content.trim()) return false

  let pos = 0
  const len = content.length

  while (pos < len) {
    pos = skipSpaces(content, pos)
    if (pos >= len) break

    const ch = content[pos]

    // 字符串 '...' / "..."
    if (ch === '"' || ch === "'") {
      const delim = ch
      pos++
      while (pos < len && content[pos] !== delim) {
        if (content[pos] === '\\') pos += 2
        else pos++
      }
      pos++
      continue
    }

    // 模板字符串 `...`
    if (ch === '`') {
      pos++
      while (pos < len && content[pos] !== '`') {
        if (content[pos] === '\\') pos += 2
        else pos++
      }
      pos++
      continue
    }

    // 快速检测 "export default"
    if (ch === 'e' && pos + 14 <= len) {
      if (content.substring(pos, pos + 14) === 'export default') {
        return true
      }

      // 也支持 export { x as default } / export { default } / export { default as x } / export { x, default }
      if (
        content[pos + 1] === 'x' &&
        content[pos + 2] === 'p' &&
        content[pos + 3] === 'o' &&
        content[pos + 4] === 'r' &&
        content[pos + 5] === 't'
      ) {
        // 在 { ... } 块中搜索 "default"
        let bracePos = content.indexOf('{', pos + 6)
        if (bracePos > 0) {
          const braceEnd = content.indexOf('}', bracePos)
          if (braceEnd > bracePos) {
            // 查找 "default" 在 {...} 内部
            if (content.substring(bracePos, braceEnd).indexOf('default') >= 0) {
              return true
            }
          }
        }
      }
    }

    pos++
  }

  return false
}

/**
 * 从源代码字符串解析配置对象
 * 返回 null 表示无法解析（调用方应回退到其他方法）
 */
export function parseConfigContent(
  content: string,
  _filePath?: string
): Record<string, unknown> | null {
  try {
    const { value: result, scan } = parseConfigContentInternal(content)
    if (result) {
      const imports = scan.imports
      if (imports.size > 0) {
        const importArray: Array<{
          name: string
          source: string
          kind: 'default' | 'named' | 'namespace'
          exported?: string
        }> = []
        for (const [name, info] of imports) {
          importArray.push({ name, ...info })
        }
        Object.defineProperty(result, '_imports', {
          value: importArray,
          enumerable: false,
          configurable: true,
          writable: true
        })
      }
    }
    return result
  } catch {
    return null
  }
}

/**
 * 从文件解析配置对象
 */
export function parseConfigFile(
  filePath: string
): Record<string, unknown> | null {
  try {
    if (!fs.existsSync(filePath)) return null
    const content = fs.readFileSync(filePath, 'utf-8')
    return parseConfigContent(content, filePath)
  } catch {
    return null
  }
}

/**
 * 便捷函数：从源代码字符串解析对象字面量
 * 直接解析 "({ name: 'home' })" 或 "{ name: 'home' }" 这种表达式形式
 */
export function parseObjectExpression(
  src: string
): Record<string, unknown> | null {
  try {
    const trimmed = src.trim()
    if (!trimmed) return null
    // 允许：({...}) 或 {...}
    let startPos = 0
    if (trimmed[0] === '(') startPos = skipSpaces(trimmed, 1)
    if (trimmed[startPos] === '{') {
      const obj = parseObjectLiteral(trimmed, startPos)
      if (obj) return obj.value
    }
    return null
  } catch {
    return null
  }
}
