/**
 * 配置提取与登记
 * @description 把独立配置与内联配置统一整理成生成上下文可消费的形态：
 *              顶层定义改名、函数压缩、import 归属登记。
 */

import path from 'node:path'
import { isIdentifierChar, scanWithState } from '../utils'
import { isCodeFragment } from '../utils/code-fragment'
import { isWhitespaceChar } from '../utils/string-scanner'
import {
  convertFunctionToArrow,
  ensureTrailingCommaInSingleGeneric,
  minifyFunctionSource
} from '../parser/minify-function'
import type { ConfigImport, PageConfigBase } from './contracts'
import { addConfigImport, type SharedScanContext } from './scanner-context'

export function generateTopLevelDefName(
  relativeProjectPath: string,
  originalName: string
): string {
  const extname = path.extname(relativeProjectPath)
  const basename = path.basename(relativeProjectPath, extname)
  const dirname = path.dirname(relativeProjectPath)

  const parts = dirname.split(/[\\/]/).filter(Boolean)
  if (basename !== 'index' && basename !== 'Index') {
    parts.push(basename)
  }

  const prefix = parts
    .filter(part => part !== 'src' && part !== 'pages')
    .map(part => part.replace(/[^a-zA-Z0-9_]/g, ''))
    .join('')

  return `${prefix}${originalName}`
}

/**
 * 把配置里的函数 / CodeFragment 收敛为「占位 key + 缓存源码」，并按需改写顶层定义引用
 * @description 这一步原先分成两趟：先由本文件的 `replaceTopLevelRefsInContent` 改名、
 *              把值重新包成 CodeFragment，再由 `core/helpers` 的 `formatFunction` 再压缩
 *              一次并换成占位 key。两趟的后果是「函数 / CodeFragment 的遍历」写了两份，
 *              且同一段源码被 minify 两到三次。合并为一趟后，操作序列与原实现逐步对应
 *              （顺序见下），因此产物逐字节不变。
 * @param nameMap 顶层定义改名表；为空表示该配置文件没有顶层定义，跳过改名与随之的二次压缩
 */
export function formatFunction(
  filePath: string,
  content: Record<string, unknown>,
  cachedFunctions: Map<string, string>,
  nameMap: Map<string, string> = new Map()
): Record<string, unknown> {
  const result: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(content)) {
    let source: string | null = null

    if (typeof value === 'function') {
      source = minifyFunctionSource(convertFunctionToArrow(value.toString()))
    } else if (isCodeFragment(value)) {
      source = minifyFunctionSource(value.source)
    }

    if (source === null) {
      result[key] = value
      continue
    }

    if (nameMap.size > 0) {
      source = replaceTopLevelRefs(source, nameMap)
    }

    const functionKey = `${filePath}-${key}`
    result[key] = functionKey
    cachedFunctions.set(functionKey, source)
  }

  return result
}

function replaceTopLevelRefs(
  source: string,
  nameMap: Map<string, string>
): string {
  let result = source
  for (const [oldName, newName] of nameMap) {
    result = replaceVariableReferences(result, oldName, newName)
  }
  return result
}

/**
 * 在字符串字面量之外做整词替换
 * @description 用于重命名顶层定义的**声明**自身（`const a = ...` → `const liba = ...`）。
 *              与 `replaceVariableReferences` 的区别是不做对象简写展开——声明处的
 *              标识符不会出现在对象键位置。不用 `RegExp` 是因为正则无法区分字符串内外，
 *              `const a = '/a/b'` 会被改写成 `const liba = '/liba/b'`。
 */
function replaceIdentifierOutsideStrings(
  source: string,
  oldName: string,
  newName: string
): string {
  let result = ''
  scanWithState(source, (token, _pos, state) => {
    if (!state.inString && token === oldName) {
      result += newName
      return
    }
    result += token
  })
  return result
}

export function replaceVariableReferences(
  source: string,
  oldName: string,
  newName: string
): string {
  let result = ''

  scanWithState(source, (token, pos, state, src) => {
    // 字符串字面量内部原样输出：否则顶层单字符变量名（如 `const a = ...`）
    // 会把字符串文本里的同名内容一并改写。模板字面量的 `${...}` 插值按代码解析，
    // 此时 inString 为 null，插值内的引用仍会正常替换。
    if (state.inString) {
      result += token
      return
    }

    if (isIdentifierChar(token)) {
      const word = token

      if (word === 'get' || word === 'set') {
        result += word
        return
      }

      if (word === oldName) {
        if (
          state.objectDepths.has(state.braceDepth) &&
          state.inObjectKey &&
          !state.afterColon &&
          !state.isComputedKey &&
          !state.inDestructuring
        ) {
          let k = pos + word.length
          while (k < src.length && isWhitespaceChar(src[k])) k++
          if (src[k] !== ':') {
            if (src[k] !== '(') {
              result += word + ': ' + newName
              state.inObjectKey = false
              state.afterColon = true
            } else {
              result += word
            }
          } else {
            result += word
          }
        } else if (state.inDestructuring) {
          result += word
        } else {
          result += newName
        }
      } else {
        result += word
      }
    } else {
      result += token
    }
  })

  return result
}

/** 已解析出的配置内容：值 + 需要搬运的 import 与顶层定义 */
export interface ResolvedConfigPayload {
  value: Record<string, unknown>
  imports: ConfigImport[]
  topLevelDefs: Array<{ name: string; source: string }>
}

/**
 * 把一份配置登记进生成上下文（独立 `*.config.*` 与页面内联配置共用）
 * @description 顶层定义重命名、import 归属、函数压缩三层处理必须保持一致，
 *              否则两种配置来源会产出不同的生成代码
 */
export function registerConfigContent(
  ctx: SharedScanContext,
  filePath: string,
  relativeProjectPath: string,
  configKey: string,
  payload: ResolvedConfigPayload,
  pagesConfig: Record<string, PageConfigBase>
): void {
  const { value: content, imports, topLevelDefs } = payload

  const nameMap = new Map<string, string>()
  if (topLevelDefs.length > 0) {
    for (let i = 0; i < topLevelDefs.length; i++) {
      const def = topLevelDefs[i]
      const newName = generateTopLevelDefName(relativeProjectPath, def.name)
      nameMap.set(def.name, newName)

      // 与引用改写共用字符串感知的替换逻辑：正则替换会把定义自身字符串
      // 字面量里的同名内容一并改掉（`const a = '/a/b'` → `'/admina/b'`）
      const renamedSource = def.name
        ? replaceIdentifierOutsideStrings(def.source, def.name, newName)
        : def.source

      const defKey = `${relativeProjectPath}-topLevel-${i}`
      ctx.cachedTopLevelDefs.add(defKey)
      ctx.cachedFunctions.set(
        defKey,
        ensureTrailingCommaInSingleGeneric(renamedSource)
      )
    }
  }

  if (imports.length > 0) {
    const configDir = path.dirname(filePath)
    for (const imp of imports) {
      addConfigImport(ctx, imp, configDir, relativeProjectPath)
    }
  }

  const configData = formatFunction(
    relativeProjectPath,
    content,
    ctx.cachedFunctions,
    nameMap
  )

  pagesConfig[configKey] = configData
  ctx.cachedConfigs.set(relativeProjectPath, configData)
}

/**
 * 插件自己消费的字段：取值非法会让配置「看起来生效、实际没发生」（`asIndex: 'false'`
 * 被当成真值、`type: 'warp'` 静默降级为 `single`），因此必须在生成期拦下。
 * 透传给路由库的字段（`meta` / `loader` / `props` 等）不做校验。
 */
