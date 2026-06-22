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
  if (!src || !src.trim()) return { value: null, scan: scanTopLevel(src) }
  const scan = scanTopLevel(src)
  if (scan.exportDefaultPos < 0) return { value: null, scan }
  let pos = scan.exportDefaultPos

  // --- 场景 A：export default { ... } ---
  pos = skipSpaces(src, pos)
  if (src[pos] === '{') {
    const obj = parseObjectLiteral(src, pos)
    if (obj) return { value: obj.value, scan }
  }

  // --- 场景 B：export default <标识符> ---
  //   B-1: 直接是一个标识符 → 查顶层变量
  //   B-2: 标识符 + ( → 是函数调用，如 defineConfig({...})
  pos = skipSpaces(src, pos)
  const ident = readIdentifier(src, pos)
  if (ident) {
    // 先看是不是函数调用
    const afterIdent = skipSpaces(src, ident.end)
    if (src[afterIdent] === '(') {
      // 扫描 ( ... ) 内部，找第一个 { ... } 对象
      const argStart = skipSpaces(src, afterIdent + 1)
      if (src[argStart] === '{') {
        const obj = parseObjectLiteral(src, argStart)
        if (obj) return { value: obj.value, scan }
      }
      // 参数是另一个标识符：defineConfig(base)
      const argIdent = readIdentifier(src, argStart)
      if (argIdent) {
        const varPos = scan.topLevelVars.get(argIdent.name)
        if (varPos !== undefined) {
          const objAtVar = parseAnyValue(src, varPos)
          if (
            objAtVar &&
            typeof objAtVar.value === 'object' &&
            objAtVar.value !== null &&
            !isCodeFragment(objAtVar.value)
          ) {
            // 如果变量 init 是对象字面量，直接用；如果是 CodeFragment（call expression）
            // 尝试再解析一遍（如 const config = defineConfig({...})）
            if (Array.isArray(objAtVar.value)) {
              // 数组不是配置对象
              return { value: null, scan }
            }
            // 如果 value 是普通对象（不包含 CodeFragment 嵌套），直接用
            const allSimple = Object.entries(objAtVar.value).every(
              ([k, v]) => !isCodeFragment(v) || k === ''
            )
            // 简单的情况：直接就是对象字面量
            if (allSimple || Object.keys(objAtVar.value).length > 0) {
              return { value: objAtVar.value as Record<string, unknown>, scan }
            }
          }
          // 如果变量 init 是 CodeFragment（如 defineConfig({...}) 被包装为代码片段）
          // 那么去源码里找 { ... } 部分手动解析
          const initStart = varPos
          const initIdent = readIdentifier(src, initStart)
          if (initIdent) {
            const after = skipSpaces(src, initIdent.end)
            if (src[after] === '(') {
              const innerArg = skipSpaces(src, after + 1)
              if (src[innerArg] === '{') {
                const obj = parseObjectLiteral(src, innerArg)
                if (obj) return { value: obj.value, scan }
              }
            }
          }
        }
      }
      return { value: null, scan }
    }
    // 纯标识符引用 → 查顶层变量
    const varPos = scan.topLevelVars.get(ident.name)
    if (varPos !== undefined) {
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
      // 如果变量 init 也是 call expression（如 const config = defineConfig({...})）
      const initIdent = readIdentifier(src, varPos)
      if (initIdent) {
        const after = skipSpaces(src, initIdent.end)
        if (src[after] === '(') {
          const innerArg = skipSpaces(src, after + 1)
          if (src[innerArg] === '{') {
            const obj2 = parseObjectLiteral(src, innerArg)
            if (obj2) return { value: obj2.value, scan }
          }
        }
      }
    }
    if (scan.exportDefaultRefName) {
      const varPos2 = scan.topLevelVars.get(scan.exportDefaultRefName)
      if (varPos2 !== undefined) {
        const obj = parseAnyValue(src, varPos2)
        if (
          obj &&
          typeof obj.value === 'object' &&
          obj.value !== null &&
          !Array.isArray(obj.value) &&
          !isCodeFragment(obj.value)
        ) {
          return { value: obj.value as Record<string, unknown>, scan }
        }
      }
    }
    return { value: null, scan }
  }

  // --- 场景 C：export default () => ({ ... }) （箭头函数导出）---
  pos = skipSpaces(src, scan.exportDefaultPos)
  const fnCap = captureFunctionSource(src, pos)
  if (fnCap) {
    // 在函数源码里找 return {...} 或直接 ({...})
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
    // () => ({...}) 形式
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
