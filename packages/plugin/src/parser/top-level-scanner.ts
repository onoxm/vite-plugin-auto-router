// ============================================================
// 顶层：查找 export default 与变量
// ============================================================
import {
  skipSpaces,
  readStringLiteral,
  readTemplateLiteral,
  readIdentifier,
  findMatchingBracket
} from './tokenizer'

export interface ImportInfo {
  source: string
  kind: 'default' | 'named' | 'namespace'
  exported?: string
}

export interface TopLevelScan {
  exportDefaultPos: number
  topLevelVars: Map<string, number>
  // 为 export { x as default } 或 export default <ident> 场景存引用名
  exportDefaultRefName: string | null
  imports: Map<string, ImportInfo>
}

export function readFromSource(src: string, pos: number): string | null {
  // 从 pos 开始，跳过空白，找 from 关键字，再跳过空白，读字符串字面量
  let p = pos
  const fromKw = readIdentifier(src, skipSpaces(src, p))
  if (fromKw && fromKw.name === 'from') {
    p = fromKw.end
  } else {
    // 没找到 from，向前找（可能是其他格式）
    // 尝试从 pos 开始找下一个字符串字面量（忽略 , } 等）
    const strStart = src.indexOf("'", pos)
    const strStartD = src.indexOf('"', pos)
    const s =
      strStart >= 0 && (strStartD < 0 || strStart < strStartD)
        ? strStart
        : strStartD
    if (s >= 0) {
      const str = readStringLiteral(src, s)
      return str ? str.value : null
    }
    return null
  }
  const strPos = skipSpaces(src, p)
  const str = readStringLiteral(src, strPos)
  return str ? str.value : null
}

export function scanTopLevel(src: string): TopLevelScan {
  const result: TopLevelScan = {
    exportDefaultPos: -1,
    topLevelVars: new Map(),
    exportDefaultRefName: null,
    imports: new Map()
  }
  let pos = 0
  while (pos < src.length) {
    pos = skipSpaces(src, pos)
    if (pos >= src.length) break
    const ch = src[pos]

    // 字符串
    if (ch === '"' || ch === "'") {
      const s = readStringLiteral(src, pos)
      if (!s) break
      pos = s.end
      continue
    }
    if (ch === '`') {
      const t = readTemplateLiteral(src, pos)
      if (!t) break
      pos = t.end
      continue
    }

    // 可能是关键字
    const ident = readIdentifier(src, pos)
    if (ident) {
      // --- import ---
      if (ident.name === 'import') {
        const afterImport = skipSpaces(src, ident.end)
        // import 'foo' （纯副作用导入）
        if (src[afterImport] === '"' || src[afterImport] === "'") {
          const s = readStringLiteral(src, afterImport)
          if (s) pos = s.end
          else pos = ident.end
          continue
        }
        // import x from 'foo'
        // import { a, b as c } from 'foo'
        // import * as ns from 'foo'
        // import def, { a } from 'foo'
        const braceIdx = src.indexOf('{', afterImport)
        const starIdx = src.indexOf('*', afterImport)
        const fromIdx = src.indexOf('from', afterImport)
        let specifiersEnd = afterImport
        if (braceIdx >= 0 && (fromIdx < 0 || braceIdx < fromIdx)) {
          const braceEnd = findMatchingBracket(src, braceIdx, '{', '}')
          if (braceEnd >= 0) {
            const inside = src.slice(braceIdx + 1, braceEnd).trim()
            if (inside) {
              inside.split(',').forEach(spec => {
                const trimmed = spec.trim()
                if (!trimmed) return
                const asIdx = trimmed.indexOf(' as ')
                const name =
                  asIdx >= 0 ? trimmed.slice(0, asIdx).trim() : trimmed
                const alias =
                  asIdx >= 0 ? trimmed.slice(asIdx + 3).trim() : name
                const fromStr = readFromSource(src, braceEnd)
                if (alias && fromStr) {
                  result.imports.set(alias, {
                    source: fromStr,
                    kind: 'named',
                    exported: name
                  })
                }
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
              const fromStr = readFromSource(src, nsIdent.end)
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
          // import def from 'foo' 或 import def, { a } from 'foo'
          const defIdent = readIdentifier(src, afterImport)
          if (
            defIdent &&
            defIdent.name !== 'from' &&
            defIdent.name !== 'type'
          ) {
            const fromStr = readFromSource(src, defIdent.end)
            if (fromStr) {
              result.imports.set(defIdent.name, {
                source: fromStr,
                kind: 'default'
              })
            }
            specifiersEnd = defIdent.end
            // 可能还有 , { a, b } from 'foo'
            const nextComma = skipSpaces(src, defIdent.end)
            if (src[nextComma] === ',') {
              const afterComma = skipSpaces(src, nextComma + 1)
              if (src[afterComma] === '{') {
                const braceEnd = findMatchingBracket(src, afterComma, '{', '}')
                if (braceEnd >= 0) {
                  const inside = src.slice(afterComma + 1, braceEnd).trim()
                  if (inside) {
                    inside.split(',').forEach(spec => {
                      const trimmed = spec.trim()
                      if (!trimmed) return
                      const asIdx = trimmed.indexOf(' as ')
                      const name =
                        asIdx >= 0 ? trimmed.slice(0, asIdx).trim() : trimmed
                      const alias =
                        asIdx >= 0 ? trimmed.slice(asIdx + 3).trim() : name
                      const fromStr2 = readFromSource(src, braceEnd)
                      if (alias && fromStr2) {
                        result.imports.set(alias, {
                          source: fromStr2,
                          kind: 'named',
                          exported: name
                        })
                      }
                    })
                  }
                  specifiersEnd = braceEnd + 1
                }
              }
            }
          }
        }
        pos = specifiersEnd
        // 跳过剩余到行尾
        while (pos < src.length && src[pos] !== '\n' && src[pos] !== ';') pos++
        if (src[pos] === ';') pos++
        continue
      }
      // --- export default ---
      if (ident.name === 'export') {
        const after = skipSpaces(src, ident.end)
        const word2 = readIdentifier(src, after)
        if (word2 && word2.name === 'default') {
          // export default <value>
          const valStart = skipSpaces(src, word2.end)
          result.exportDefaultPos = valStart
          // 如果后面跟的是标识符（export default foo），记录引用名
          const ref = readIdentifier(src, valStart)
          if (ref) {
            // 检查是否为 function/class 关键字（那是声明，不是引用）
            if (ref.name !== 'function' && ref.name !== 'class') {
              result.exportDefaultRefName = ref.name
            }
          }
          pos = valStart
          // 不再继续扫描——找到 export default 就够了
          break
        }
        // export { ... }
        if (src[after] === '{') {
          const braceEnd = findMatchingBracket(src, after, '{', '}')
          if (braceEnd >= 0) {
            const inside = src.slice(after + 1, braceEnd).trim()
            // 查找 x as default
            if (/as\s+default\b/.test(inside)) {
              const m = inside.match(/(\w+)\s+as\s+default/)
              if (m) {
                result.exportDefaultRefName = m[1]
                result.exportDefaultPos = braceEnd + 1
                break
              }
            }
            // ...default
            if (/\bdefault\b/.test(inside)) {
              result.exportDefaultPos = braceEnd + 1
              break
            }
          }
          pos = braceEnd >= 0 ? braceEnd + 1 : ident.end
          continue
        }
        pos = ident.end
        continue
      }
      // --- const / let / var ---
      if (
        ident.name === 'const' ||
        ident.name === 'let' ||
        ident.name === 'var'
      ) {
        pos = skipSpaces(src, ident.end)
        const varName = readIdentifier(src, pos)
        if (varName) {
          pos = skipSpaces(src, varName.end)
          if (src[pos] === '=') {
            pos = skipSpaces(src, pos + 1)
            result.topLevelVars.set(varName.name, pos)
            // 跳过整行到行尾或分号（足够粗）
            while (pos < src.length && src[pos] !== ';' && src[pos] !== '\n')
              pos++
            continue
          }
        }
        pos = ident.end
        continue
      }
      // 普通标识符：跳过
      pos = ident.end
      continue
    }

    // 其他字符：跳过
    pos++
  }
  return result
}
