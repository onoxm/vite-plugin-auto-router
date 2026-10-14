import {
  skipRegexLiteral,
  skipToEndOfLineOrSemicolon,
  skipToEndOfStatement
} from '../utils/string-scanner'
import {
  findMatchingBracket,
  readIdentifier,
  readStringLiteral,
  skipSpaces,
  skipString
} from './tokenizer'

export interface ImportInfo {
  source: string
  kind: 'default' | 'named' | 'namespace'
  exported?: string
}

export interface TopLevelDef {
  name: string
  source: string
}

export interface TopLevelScan {
  exportDefaultPos: number
  topLevelVars: Map<string, number>
  imports: Map<string, ImportInfo>
  hasNamedExport: boolean
  topLevelDefs: TopLevelDef[]
}

// ============================================================================
// Import 解析辅助函数
// ============================================================================

function readFromSource(
  src: string,
  pos: number,
  cache: Map<number, string | null>
): string | null {
  if (cache.has(pos)) {
    return cache.get(pos)!
  }
  let p = pos
  const fromKw = readIdentifier(src, skipSpaces(src, p))
  if (fromKw && fromKw.name === 'from') {
    p = fromKw.end
  } else {
    const strStart = src.indexOf("'", pos)
    const strStartD = src.indexOf('"', pos)
    const s =
      strStart >= 0 && (strStartD < 0 || strStart < strStartD)
        ? strStart
        : strStartD
    if (s >= 0) {
      const str = readStringLiteral(src, s)
      const result = str ? str.value : null
      cache.set(pos, result)
      return result
    }
    cache.set(pos, null)
    return null
  }
  const strPos = skipSpaces(src, p)
  const str = readStringLiteral(src, strPos)
  const result = str ? str.value : null
  cache.set(pos, result)
  return result
}

function parseNamedImports(
  inside: string,
  fromStr: string | null
): Array<{ name: string; exported?: string }> {
  const result: Array<{ name: string; exported?: string }> = []
  if (!inside) return result

  inside.split(',').forEach(spec => {
    const trimmed = spec.trim()
    if (!trimmed) return
    const asIdx = trimmed.indexOf(' as ')
    const name = asIdx >= 0 ? trimmed.slice(0, asIdx).trim() : trimmed
    const alias = asIdx >= 0 ? trimmed.slice(asIdx + 3).trim() : name
    if (alias && fromStr) {
      result.push({ name: alias, exported: name })
    }
  })

  return result
}

/**
 * 记录 `import Default, ...` 形式的 default 名
 * @description 必须在下方的分支判断之前调用：`import Default, { named } from 'x'`
 *              里 `{` 早于 `from`，命名分支会接管整条语句，而它只解析花括号内部；
 *              同理 `import Default, * as ns from 'x'` 由命名空间分支接管。
 *              default 名只能在这里取出，否则整段被丢弃。
 *              只处理「标识符后面紧跟逗号」的形式，`import Default from 'x'` 仍由
 *              default 分支处理（避免重复写入）。
 */
function recordDefaultImport(
  src: string,
  afterImport: number,
  result: TopLevelScan,
  cache: Map<number, string | null>
): void {
  const ident = readIdentifier(src, afterImport)
  if (!ident || ident.name === 'type') return
  if (src[skipSpaces(src, ident.end)] !== ',') return

  const source = readFromSource(src, ident.end, cache)
  if (source) {
    result.imports.set(ident.name, { source, kind: 'default' })
  }
}

function handleImportStatement(
  src: string,
  pos: number,
  result: TopLevelScan,
  cache: Map<number, string | null>
): number {
  const ident = readIdentifier(src, pos)!
  const afterImport = skipSpaces(src, ident.end)

  if (src[afterImport] === '"' || src[afterImport] === "'") {
    const s = readStringLiteral(src, afterImport)
    return s ? s.end : pos + 6
  }

  const braceIdx = src.indexOf('{', afterImport)
  const starIdx = src.indexOf('*', afterImport)
  const fromIdx = src.indexOf('from', afterImport)
  let specifiersEnd = afterImport

  // default 名必须先取：下面的分支只解析花括号 / 星号内部
  recordDefaultImport(src, afterImport, result, cache)

  if (braceIdx >= 0 && (fromIdx < 0 || braceIdx < fromIdx)) {
    const braceEnd = findMatchingBracket(src, braceIdx, '{', '}')
    if (braceEnd >= 0) {
      const inside = src.slice(braceIdx + 1, braceEnd).trim()
      const namedImports = parseNamedImports(
        inside,
        readFromSource(src, braceEnd, cache)
      )
      for (const imp of namedImports) {
        result.imports.set(imp.name, {
          source: readFromSource(src, braceEnd, cache)!,
          kind: 'named',
          exported: imp.exported
        })
      }
      specifiersEnd = braceEnd + 1
    }
  } else if (starIdx >= 0 && (fromIdx < 0 || starIdx < fromIdx)) {
    const asWordEnd = skipSpaces(src, starIdx + 1)
    const asWord = readIdentifier(src, asWordEnd)
    if (asWord && asWord.name === 'as') {
      const nsIdent = readIdentifier(src, skipSpaces(src, asWord.end))
      if (nsIdent) {
        const fromStr = readFromSource(src, nsIdent.end, cache)
        if (fromStr) {
          result.imports.set(nsIdent.name, {
            source: fromStr,
            kind: 'namespace'
          })
        }
        specifiersEnd = nsIdent.end
      }
    }
  } else {
    const defIdent = readIdentifier(src, afterImport)
    if (defIdent && defIdent.name !== 'from' && defIdent.name !== 'type') {
      const fromStr = readFromSource(src, defIdent.end, cache)
      if (fromStr) {
        result.imports.set(defIdent.name, {
          source: fromStr,
          kind: 'default'
        })
      }
      specifiersEnd = defIdent.end
      // `import Default, { named } / * as ns` 不走这里：`{` / `*` 早于 `from` 时
      // 由上面的命名或命名空间分支接管，default 名已在 recordDefaultImport 中取出
    }
  }

  return skipToEndOfStatement(src, specifiersEnd)
}

// ============================================================================
// Export 解析辅助函数
// ============================================================================

function handleExportDefault(
  src: string,
  pos: number,
  result: TopLevelScan
): number {
  const valStart = skipSpaces(src, pos + 14)
  result.exportDefaultPos = valStart

  const ref = readIdentifier(src, valStart)

  if (ref && src[skipSpaces(src, ref.end)] === '(') {
    const parenStart = skipSpaces(src, ref.end)
    const parenEnd = findMatchingBracket(src, parenStart, '(', ')')
    if (parenEnd >= 0) {
      return parenEnd + 1
    }
  }

  const valStartAfterSkip = skipSpaces(src, valStart)
  if (src[valStartAfterSkip] === '{') {
    const braceEnd = findMatchingBracket(src, valStartAfterSkip, '{', '}')
    if (braceEnd >= 0) {
      return braceEnd + 1
    }
  }

  return skipToEndOfStatement(src, valStart)
}

function handleExportNamedBlock(
  src: string,
  pos: number,
  result: TopLevelScan
): number {
  const after = skipSpaces(src, pos + 6)
  const braceEnd = findMatchingBracket(src, after, '{', '}')

  if (braceEnd >= 0) {
    const inside = src.slice(after + 1, braceEnd).trim()

    if (/as\s+default\b/.test(inside)) {
      const m = inside.match(/(\w+)\s+as\s+default/)
      if (m) {
        const varPos = result.topLevelVars.get(m[1])
        result.exportDefaultPos = varPos !== undefined ? varPos : braceEnd + 1
      }
    }

    if (/\bdefault\b/.test(inside)) {
      if (result.exportDefaultPos < 0) {
        result.exportDefaultPos = braceEnd + 1
      }
    }

    const parts = inside
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
    const hasNonDefaultExport = parts.some(p => {
      const clean = p.replace(/\s+as\s+/g, ' ')
      return !clean.includes('default')
    })

    if (hasNonDefaultExport) {
      result.hasNamedExport = true
    }
  }

  return braceEnd >= 0 ? braceEnd + 1 : pos + 6
}

function handleExportStatement(
  src: string,
  pos: number,
  result: TopLevelScan
): number {
  const after = skipSpaces(src, pos + 6)
  const word2 = readIdentifier(src, after)

  if (word2 && word2.name === 'default') {
    return handleExportDefault(src, pos, result)
  }

  if (src[after] === '{') {
    return handleExportNamedBlock(src, pos, result)
  }

  if (
    word2 &&
    (word2.name === 'function' ||
      word2.name === 'const' ||
      word2.name === 'let' ||
      word2.name === 'var' ||
      word2.name === 'class')
  ) {
    result.hasNamedExport = true

    if (word2.name === 'function' || word2.name === 'class') {
      const fnName = readIdentifier(src, skipSpaces(src, word2.end))
      let fnPos = fnName ? fnName.end : word2.end
      fnPos = skipSpaces(src, fnPos)
      if (src[fnPos] === '(') {
        const braceStart = src.indexOf('{', fnPos)
        if (braceStart >= 0) {
          const braceEnd = findMatchingBracket(src, braceStart, '{', '}')
          return braceEnd >= 0 ? braceEnd + 1 : fnPos
        }
      }
      return fnPos
    } else {
      return skipToEndOfStatement(src, pos)
    }
  }

  return pos + 6
}

// ============================================================================
// 变量/函数定义解析辅助函数
// ============================================================================

function skipGenericParameters(src: string, pos: number): number {
  if (src[pos] !== '<') return pos

  let genDepth = 0
  let genPos = pos
  while (genPos < src.length) {
    const ch = src[genPos]
    if (ch === '"' || ch === "'" || ch === '`') {
      const newPos = skipString(src, genPos)
      if (newPos === genPos) break
      genPos = newPos
      continue
    }
    if (ch === '<') {
      genDepth++
      genPos++
      continue
    }
    if (ch === '>') {
      genDepth--
      genPos++
      if (genDepth === 0) {
        return skipSpaces(src, genPos)
      }
      continue
    }
    genPos++
  }

  return pos
}

function handleVariableDeclaration(
  src: string,
  pos: number,
  result: TopLevelScan,
  lastDefStart: number
): { pos: number; lastDefStart: number } {
  // 调用方已保证此处是 const / let / var，只有 const 需要 5 个字符
  // startsWith 带起始偏移可零拷贝，避免每次 slice(pos) 复制剩余整串
  const keywordLen = src.startsWith('const', pos) ? 5 : 3
  pos = skipSpaces(src, pos + keywordLen)

  const varName = readIdentifier(src, pos)
  if (!varName) {
    return { pos: pos + keywordLen, lastDefStart: -1 }
  }

  pos = skipSpaces(src, varName.end)
  if (src[pos] !== '=') {
    return { pos: varName.end, lastDefStart: -1 }
  }

  pos = skipSpaces(src, pos + 1)
  result.topLevelVars.set(varName.name, pos)

  let tempPos = skipGenericParameters(src, pos)

  if (src[tempPos] === '(') {
    const parenEnd = findMatchingBracket(src, tempPos, '(', ')')
    if (parenEnd >= 0) {
      tempPos = skipSpaces(src, parenEnd + 1)
    }
  }

  if (src[tempPos] === '=' && src[tempPos + 1] === '>') {
    tempPos = skipSpaces(src, tempPos + 2)

    if (src[tempPos] === '{') {
      const braceEnd = findMatchingBracket(src, tempPos, '{', '}')
      if (braceEnd >= 0) {
        pos = braceEnd + 1
      }
    } else if (src[tempPos] === '(') {
      const parenEnd = findMatchingBracket(src, tempPos, '(', ')')
      if (parenEnd >= 0) {
        pos = parenEnd + 1
      }
    } else {
      pos = skipToEndOfLineOrSemicolon(src, pos)
    }
  } else {
    pos = skipToEndOfLineOrSemicolon(src, pos)
  }

  if (lastDefStart >= 0) {
    const defEnd = src[pos] === ';' ? pos + 1 : pos
    result.topLevelDefs.push({
      name: varName.name,
      source: src.slice(lastDefStart, defEnd).trim()
    })
  }

  if (src[pos] === ';') pos++

  return { pos, lastDefStart: -1 }
}

function handleFunctionOrClassDeclaration(
  src: string,
  pos: number,
  result: TopLevelScan,
  lastDefStart: number
): { pos: number; lastDefStart: number } {
  const keywordLen = src.startsWith('function', pos) ? 8 : 5
  const fnName = readIdentifier(src, skipSpaces(src, pos + keywordLen))
  let fnPos = fnName ? fnName.end : pos + keywordLen
  fnPos = skipSpaces(src, fnPos)

  if (src[fnPos] === '(' || src[fnPos] === '{') {
    const braceStart = src[fnPos] === '(' ? src.indexOf('{', fnPos) : fnPos
    if (braceStart >= 0) {
      const braceEnd = findMatchingBracket(src, braceStart, '{', '}')
      pos = braceEnd >= 0 ? braceEnd + 1 : fnPos
    } else {
      pos = fnPos
    }
  } else {
    pos = fnPos
  }

  if (lastDefStart >= 0) {
    result.topLevelDefs.push({
      name: fnName?.name || '',
      source: src.slice(lastDefStart, pos).trim()
    })
  }

  return { pos, lastDefStart: -1 }
}

// ============================================================================
// 主扫描函数
// ============================================================================

/**
 * 空的扫描结果
 * @description `TopLevelScan` 形状的**唯一构造点**：`scanTopLevel` 的初始化与
 *              `config-parser` 的「空源码」早退分支原先各写一份字面量，
 *              给该类型加字段时两处都得改（漏一处不会报错，只会静默少一个字段）。
 *              返回类型的显式标注使其自校验：接口加字段后这里会直接编译失败。
 */
export const createEmptyTopLevelScan = (): TopLevelScan => ({
  exportDefaultPos: -1,
  topLevelVars: new Map(),
  imports: new Map(),
  hasNamedExport: false,
  topLevelDefs: []
})

/**
 * 顶层扫描：识别 import / export / 顶层变量与函数声明
 * @description 字符串、注释（`skipSpaces` 已在每轮开头处理）与正则字面量都要整体跳过。
 *              正则里的 `"` 会被当成字符串定界符，而 `readStringLiteral` 找不到闭合引号时
 *              返回 null，本循环随即 `break` —— 其后的 `export default` 就再也扫不到
 *              （见 `skipRegexLiteral`）。
 */
export function scanTopLevel(src: string): TopLevelScan {
  const result: TopLevelScan = createEmptyTopLevelScan()

  const readFromSourceCache = new Map<number, string | null>()

  let pos = 0
  let lastDefStart = -1

  while (pos < src.length) {
    pos = skipSpaces(src, pos)
    if (pos >= src.length) break

    const ch = src[pos]

    if (lastDefStart < 0) {
      lastDefStart = pos
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      const newPos = skipString(src, pos)
      if (newPos === pos) break
      pos = newPos
      continue
    }

    if (ch === '/') {
      // 上面的 skipSpaces 已排除 `//` `/*`，这里的 `/` 只可能是正则或除号
      const afterRegex = skipRegexLiteral(src, pos)
      if (afterRegex > pos) {
        pos = afterRegex
        continue
      }
    }

    const ident = readIdentifier(src, pos)
    if (!ident) {
      pos++
      continue
    }

    if (ident.name === 'import') {
      pos = handleImportStatement(src, pos, result, readFromSourceCache)
      lastDefStart = -1
      continue
    }

    if (ident.name === 'export') {
      pos = handleExportStatement(src, pos, result)
      lastDefStart = -1
      continue
    }

    if (
      ident.name === 'const' ||
      ident.name === 'let' ||
      ident.name === 'var'
    ) {
      const resultObj = handleVariableDeclaration(
        src,
        pos,
        result,
        lastDefStart
      )
      pos = resultObj.pos
      lastDefStart = resultObj.lastDefStart
      continue
    }

    if (ident.name === 'function' || ident.name === 'class') {
      const resultObj = handleFunctionOrClassDeclaration(
        src,
        pos,
        result,
        lastDefStart
      )
      pos = resultObj.pos
      lastDefStart = resultObj.lastDefStart
      continue
    }

    pos = ident.end
  }

  return result
}
