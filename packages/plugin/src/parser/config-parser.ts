/**
 * 配置文件解析的公开 API 实现
 * @description 基于 top-level-scanner + object-parser，提供配置对象解析、
 *              default export 检测、对象字面量解析等能力
 */
import { isCodeFragment } from '../utils/code-fragment'
import { skipRegexLiteral } from '../utils/string-scanner'
import {
  captureFunctionSource,
  parseAnyValue,
  parseObjectLiteral
} from './object-parser'
import {
  findMatchingBracket,
  readIdentifier,
  readStringLiteral,
  readTemplateLiteral,
  skipSpaces
} from './tokenizer'
import type { TopLevelDef, TopLevelScan } from './top-level-scanner'
import { createEmptyTopLevelScan, scanTopLevel } from './top-level-scanner'

/**
 * 解析「调用首个实参是对象字面量」的形态：`ident({ ... })`
 * @description 这一步原先在 `export default defineConfig({...})` 分支与「变量初始化是
 *              `defineConfig` 调用」分支里各写一份（跳过空白 → 判 `{` → `parseObjectLiteral`）。
 *              两处调用点的其余分支并不相同（一处先试 `parseAnyValue`，另一处还支持
 *              `defineConfig(ident)`），因此只收敛共同的那一步。
 * @param parenPos 期望为 `(` 的位置
 * @returns 解析出的配置对象；不是该形态时返回 null
 */
const parseCallObjectArgument = (
  src: string,
  parenPos: number
): Record<string, unknown> | null => {
  if (src[parenPos] !== '(') return null
  const argStart = skipSpaces(src, parenPos + 1)
  if (src[argStart] !== '{') return null
  const obj = parseObjectLiteral(src, argStart)
  return obj ? obj.value : null
}

/**
 * 从 `startPos` 起把一段「配置对象」的方言解析为对象
 * @description `*.config.*` 的 `export default` 与页面内联 `routeConfig` 共用同一套
 *              有效性规则（对象字面量 / `defineConfig({...})` / 箭头或函数返回对象），
 *              差异只在「起点从哪来」：前者是 `scan.exportDefaultPos`，后者是命名声明的
 *              初始化器位置。解析失败返回 null，由调用方决定静默跳过还是报错。
 */
export function parseConfigValueAt(
  src: string,
  startPos: number,
  scan: TopLevelScan
): Record<string, unknown> | null {
  let pos = skipSpaces(src, startPos)

  // Pattern 1: export default { ... }
  pos = skipSpaces(src, pos)
  if (src[pos] === '{') {
    const obj = parseObjectLiteral(src, pos)
    if (obj) return obj.value
  }

  // Pattern 2: export default <identifier>
  //   - ident points to object literal or defineConfig({...})
  //   - ident(...) means defineConfig-like call
  const resolveValueFromVarPos = (
    varPos: number
  ): Record<string, unknown> | null => {
    const obj = parseAnyValue(src, varPos)
    if (
      obj &&
      typeof obj.value === 'object' &&
      obj.value !== null &&
      !Array.isArray(obj.value) &&
      !isCodeFragment(obj.value)
    ) {
      return obj.value as Record<string, unknown>
    }
    // 如果变量 init 是 defineConfig({...}) 调用，手动解析
    const initIdent = readIdentifier(src, varPos)
    if (initIdent) {
      const fromCall = parseCallObjectArgument(
        src,
        skipSpaces(src, initIdent.end)
      )
      if (fromCall) return fromCall
    }
    return null
  }

  // Pattern 2: <identifier>（变量引用或 defineConfig 调用）
  pos = skipSpaces(src, pos)
  const ident = readIdentifier(src, pos)
  // `function` / `async` 是 Pattern 3 的函数起点，不能被当成标识符引用
  if (ident && ident.name !== 'function' && ident.name !== 'async') {
    const afterIdent = skipSpaces(src, ident.end)
    if (src[afterIdent] === '(') {
      // Case A: defineConfig({ ... }) 或 defineConfig(ident)
      const fromCall = parseCallObjectArgument(src, afterIdent)
      if (fromCall) return fromCall
      const argStart = skipSpaces(src, afterIdent + 1)
      const argIdent = readIdentifier(src, argStart)
      if (argIdent) {
        const varPos = scan.topLevelVars.get(argIdent.name)
        if (varPos !== undefined) {
          const resolved = resolveValueFromVarPos(varPos)
          if (resolved) return resolved
        }
      }
    } else {
      // Case B: 纯标识符，查顶层变量
      const varPos = scan.topLevelVars.get(ident.name)
      if (varPos !== undefined) {
        const resolved = resolveValueFromVarPos(varPos)
        if (resolved) return resolved
      }
    }
    // 解析失败不在这里返回 null：`x => ({...})` 之类的单参箭头函数
    // 也会先被读成标识符，需要继续交给 Pattern 3 处理
  }

  // Pattern 3: export default () => ({ ... }) 或箭头函数块体 return { ... }
  // 辅助函数：在给定位置尝试解析 { ... } 或 ({ ... })
  const tryParseObjectAfter = (
    fnSrc: string,
    pos: number
  ): Record<string, unknown> | null => {
    if (fnSrc[pos] === '{') {
      const obj = parseObjectLiteral(fnSrc, pos)
      if (obj) return obj.value
    }
    if (fnSrc[pos] === '(') {
      const inner = skipSpaces(fnSrc, pos + 1)
      if (fnSrc[inner] === '{') {
        const obj = parseObjectLiteral(fnSrc, inner)
        if (obj) return obj.value
      }
    }
    return null
  }

  pos = skipSpaces(src, startPos)
  const fnCap = captureFunctionSource(src, pos)
  if (fnCap) {
    const fnSrc = fnCap.source
    const retIdx = fnSrc.indexOf('return')
    if (retIdx >= 0) {
      const afterReturn = skipSpaces(fnSrc, retIdx + 6)
      const obj = tryParseObjectAfter(fnSrc, afterReturn)
      if (obj) return obj
    }
    // () => ({...}) 或 () => {...} 形式
    const arrowIdx = fnSrc.indexOf('=>')
    if (arrowIdx >= 0) {
      const afterArrow = skipSpaces(fnSrc, arrowIdx + 2)
      const obj = tryParseObjectAfter(fnSrc, afterArrow)
      if (obj) return obj
    }
  }

  return null
}

function parseConfigContentInternal(
  src: string,
  configName?: string
): {
  value: Record<string, unknown> | null
  scan: TopLevelScan
  /** 解析来源：默认导出，还是具名导出 `routeConfig` */
  source: 'default' | 'named'
} {
  if (!src || !src.trim()) {
    return { value: null, scan: createEmptyTopLevelScan(), source: 'default' }
  }
  const scan = scanTopLevel(src)

  if (scan.exportDefaultPos >= 0) {
    return {
      value: parseConfigValueAt(src, scan.exportDefaultPos, scan),
      scan,
      source: 'default'
    }
  }

  // 具名写法：`export const routeConfig = ...`（与页面内联配置同名）
  if (configName && scan.exportedNames.has(configName)) {
    const initPos = scan.topLevelVars.get(configName)
    return {
      value:
        initPos === undefined ? null : parseConfigValueAt(src, initPos, scan),
      scan,
      source: 'named'
    }
  }

  return { value: null, scan, source: 'default' }
}

/**
 * 轻量级检测：源代码中是否包含 export default
 * - 跳过注释（//... 和 /* ... *\/）
 * - 跳过字符串字面量（'...' "..." `...`）
 * - 跳过正则字面量（/.../flags）—— 正则里的 `"` `'` 不是字符串定界符，
 *   当成定界符会让扫描器把后面的代码吞进「字符串」里（详见 `skipRegexLiteral`）
 * - 不创建 Map/Set/识别 import（比 scanTopLevel 更轻）
 * 用于组件文件的快速预检
 */
export function hasDefaultExportInContent(content: string): boolean {
  if (!content || !content.trim()) return false

  if (!content.includes('export')) return false

  let pos = 0
  const len = content.length

  while (pos < len) {
    pos = skipSpaces(content, pos)
    if (pos >= len) break

    const ch = content[pos]

    if (ch === '/') {
      // 上面那轮 skipSpaces 已经处理过 `//` `/*`，这里的 `/` 只可能是正则或除号
      const afterRegex = skipRegexLiteral(content, pos)
      if (afterRegex > pos) {
        pos = afterRegex
        continue
      }
    }

    if (ch === '"' || ch === "'") {
      const str = readStringLiteral(content, pos)
      if (!str) break
      pos = str.end
      continue
    }

    if (ch === '`') {
      const tpl = readTemplateLiteral(content, pos)
      if (!tpl) break
      pos = tpl.end
      continue
    }

    if (ch === 'e' && pos + 14 <= len) {
      if (content.substring(pos, pos + 14) === 'export default') {
        return true
      }

      if (
        content[pos + 1] === 'x' &&
        content[pos + 2] === 'p' &&
        content[pos + 3] === 'o' &&
        content[pos + 4] === 'r' &&
        content[pos + 5] === 't'
      ) {
        let bracePos = content.indexOf('{', pos + 6)
        if (bracePos > 0) {
          const braceEnd = findMatchingBracket(content, bracePos, '{', '}')
          if (braceEnd > bracePos) {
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

export interface ParsedConfigResult {
  value: Record<string, unknown>
  imports: Array<{
    name: string
    source: string
    kind: 'default' | 'named' | 'namespace'
    exported?: string
  }>
  topLevelDefs: TopLevelDef[]
  hasNamedExport: boolean
}

/**
 * 从源代码字符串解析配置对象
 * @param configName 允许的具名导出（如 `routeConfig`）；不传则只接受默认导出
 * 返回 null 表示无法解析（调用方应回退到其他方法）
 */
export function parseConfigContent(
  content: string,
  configName?: string
): ParsedConfigResult | null {
  try {
    const { value, scan, source } = parseConfigContentInternal(
      content,
      configName
    )
    if (!value) return null

    const imports: ParsedConfigResult['imports'] = []
    if (scan.imports.size > 0) {
      for (const [name, info] of scan.imports) {
        imports.push({ name, ...info })
      }
    }

    // 具名写法下，配置自身的导出名不算「额外的具名导出」；
    // 默认导出写法保持原有判定，任何具名导出都拒绝
    const hasNamedExport =
      source === 'named'
        ? Array.from(scan.exportedNames).some(name => name !== configName)
        : scan.hasNamedExport

    // 具名写法里 `export const routeConfig = ...` 会被顶层定义扫描收进
    // topLevelDefs；它就是配置本身，不能当作「需要搬进生成文件的定义」再输出一遍
    const topLevelDefs =
      source === 'named'
        ? scan.topLevelDefs.filter(def => def.name !== configName)
        : scan.topLevelDefs

    return {
      value,
      imports,
      topLevelDefs,
      hasNamedExport
    }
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
