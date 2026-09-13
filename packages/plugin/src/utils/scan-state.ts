import { isEscaped } from './string-scanner'

function isWhitespaceCode(code: number): boolean {
  return code === 32 || (code >= 9 && code <= 13)
}

function isWordCharCode(code: number): boolean {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95 ||
    code === 36
  )
}

export interface ScannerState {
  braceDepth: number
  parenDepth: number
  bracketDepth: number
  inObjectKey: boolean
  afterColon: boolean
  objectDepths: Set<number>
  isComputedKey: boolean
  inParamList: boolean
  seenArrow: boolean
  inDestructuring: boolean
  /**
   * 当前所处的字符串定界符，`null` 表示位于代码中
   * @description 模板字面量的 `${...}` 插值表达式按代码解析，此时该值为 `null`，
   *              回调据此即可区分「字符串文本」与「表达式」。
   */
  inString: '"' | "'" | '`' | null
}

export interface SimpleBracketState {
  braceDepth: number
  parenDepth: number
  bracketDepth: number
  inString: '"' | "'" | '`' | null
}

function createScannerState(): ScannerState {
  return {
    braceDepth: 0,
    parenDepth: 0,
    bracketDepth: 0,
    inObjectKey: false,
    afterColon: false,
    objectDepths: new Set(),
    isComputedKey: false,
    inParamList: false,
    seenArrow: false,
    inDestructuring: false,
    inString: null
  }
}

export type StateTransitionCallback = (
  ch: string,
  pos: number,
  state: ScannerState,
  src: string
) =>
  | { continue: false; pos?: number }
  | { inObjectKey?: boolean; afterColon?: boolean; isComputedKey?: boolean }
  | void

function skipWhitespaceBackward(src: string, from: number): number {
  let k = from
  while (k >= 0 && isWhitespaceCode(src.charCodeAt(k))) k--
  return k
}

function readWordBackward(
  src: string,
  end: number
): { start: number; word: string } {
  let start = end
  while (start >= 0 && isWordCharCode(src.charCodeAt(start))) start--
  return { start: start + 1, word: src.slice(start + 1, end + 1) }
}

function handleOpenParen(src: string, pos: number, state: ScannerState): void {
  if (state.seenArrow) {
    state.seenArrow = false
    return
  }
  if (state.inParamList) return

  const k = skipWhitespaceBackward(src, pos - 1)

  if (k >= 0 && src[k] === '>') {
    state.inParamList = true
    return
  }
  if (k >= 0 && src[k] === '{') {
    const m = skipWhitespaceBackward(src, k - 1)
    if (m >= 0 && src[m] === '>') {
      state.inParamList = true
    }
    return
  }
  if (k < 0) {
    state.inParamList = true
    return
  }

  const { start: wordStart, word: prevWord } = readWordBackward(src, k)

  if (prevWord === 'function' || prevWord === 'new') {
    state.inParamList = true
    return
  }
  if (isWordCharCode(src.charCodeAt(k))) {
    const funcStart = skipWhitespaceBackward(src, wordStart - 1)
    if (funcStart >= 0) {
      const { word: funcWord } = readWordBackward(src, funcStart)
      if (funcWord === 'function') {
        state.inParamList = true
      }
    }
  }
}

function handleOpenBrace(src: string, pos: number, state: ScannerState): void {
  const k = skipWhitespaceBackward(src, pos - 1)
  const beforeBrace = k >= 0 ? src[k] : ''

  const isArrowFunctionBody = beforeBrace === '>'

  let isArrowReturnObject = false
  if (beforeBrace === '(') {
    const m = skipWhitespaceBackward(src, k - 1)
    isArrowReturnObject = m >= 0 && src[m] === '>'
  }

  const isParamDestructure =
    !isArrowFunctionBody && !isArrowReturnObject && state.inParamList
  if (isParamDestructure) {
    state.inDestructuring = true
  }

  const isFunctionBody =
    !isArrowFunctionBody &&
    !isArrowReturnObject &&
    !isParamDestructure &&
    beforeBrace === ')'

  const isObject =
    !isArrowFunctionBody && !isParamDestructure && !isFunctionBody
  state.inObjectKey = isObject
  state.afterColon = false
  state.isComputedKey = false
  if (isObject) {
    state.objectDepths.add(state.braceDepth)
  }
}

/**
 * 状态化扫描：逐字符（标识符按整词）回调，同时维护括号深度、对象键上下文等状态
 * @description 回调可经 `state.inString` 区分「字符串字面量文本」与「代码」；
 *              模板字面量的 `${...}` 插值表达式按代码解析（此时 `inString` 为 `null`）。
 *              例外：嵌套模板字面量的插值不再单独追踪。
 */
export function scanWithState(
  src: string,
  callback: StateTransitionCallback,
  startPos = 0
): ScannerState {
  const state = createScannerState()
  let pos = startPos
  // 模板字面量插值深度：1 表示位于 `${` 之后、尚未遇到真实花括号的表达式内部
  let templateExprDepth = 0

  while (pos < src.length) {
    const ch = src[pos]

    // 字符串文本：整段透传，不做词法解释
    if (state.inString) {
      // 模板字面量的 `${`：切回代码模式，使插值表达式内的标识符能被正常识别
      if (
        state.inString === '`' &&
        templateExprDepth === 0 &&
        ch === '$' &&
        src[pos + 1] === '{'
      ) {
        templateExprDepth = 1
        state.inString = null
        callback('$', pos, state, src)
        callback('{', pos + 1, state, src)
        pos += 2
        continue
      }

      callback(ch, pos, state, src)
      if (ch === '\\' && pos + 1 < src.length) {
        callback(src[pos + 1], pos + 1, state, src)
        pos += 2
        continue
      }
      if (ch === state.inString) {
        state.inString = null
        pos++
        continue
      }
      pos++
      continue
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      callback(ch, pos, state, src)
      state.inString = ch
      pos++
      continue
    }

    if (ch === '(') {
      state.parenDepth++
      handleOpenParen(src, pos, state)
      callback(ch, pos, state, src)
      pos++
      continue
    }

    if (ch === ')') {
      state.parenDepth--
      if (state.inParamList && state.parenDepth === 0) {
        state.inParamList = false
      }
      callback(ch, pos, state, src)
      pos++
      continue
    }

    if (ch === '[') {
      state.bracketDepth++
      state.isComputedKey =
        state.objectDepths.has(state.braceDepth) &&
        state.inObjectKey &&
        !state.afterColon
      callback(ch, pos, state, src)
      pos++
      continue
    }

    if (ch === ']') {
      state.bracketDepth--
      if (state.isComputedKey) {
        state.isComputedKey = false
        state.inObjectKey = false
        state.afterColon = false
      }
      callback(ch, pos, state, src)
      pos++
      continue
    }

    if (ch === '{') {
      // 插值表达式内部的真实花括号：与普通代码同样解析（对象字面量等）
      if (templateExprDepth > 0) templateExprDepth++
      state.braceDepth++
      handleOpenBrace(src, pos, state)
      callback(ch, pos, state, src)
      pos++
      continue
    }

    if (ch === '}') {
      if (templateExprDepth > 1) {
        // 插值表达式内部真实花括号的闭合
        templateExprDepth--
      } else if (templateExprDepth === 1) {
        // 插值的结束 `}`：不是真实花括号，仅切回模板字面量文本
        templateExprDepth = 0
        state.inString = '`'
        callback(ch, pos, state, src)
        pos++
        continue
      }
      state.objectDepths.delete(state.braceDepth)
      state.braceDepth--
      if (state.inDestructuring && state.braceDepth === 0) {
        state.inDestructuring = false
      }
      callback(ch, pos, state, src)
      pos++
      continue
    }

    if (ch === ':') {
      if (
        state.objectDepths.has(state.braceDepth) &&
        state.inObjectKey &&
        !state.afterColon &&
        !state.isComputedKey
      ) {
        state.inObjectKey = false
        state.afterColon = true
      }
      callback(ch, pos, state, src)
      pos++
      continue
    }

    if (ch === ',') {
      if (state.objectDepths.has(state.braceDepth)) {
        state.inObjectKey = true
        state.afterColon = false
        state.isComputedKey = false
      }
      callback(ch, pos, state, src)
      pos++
      continue
    }

    if (ch === '>') {
      state.seenArrow = true
      callback(ch, pos, state, src)
      pos++
      continue
    }

    if (isWordCharCode(ch.charCodeAt(0))) {
      let j = pos
      while (j < src.length && isWordCharCode(src.charCodeAt(j))) j++
      const word = src.slice(pos, j)

      if (word === 'get' || word === 'set') {
        state.inObjectKey = true
        state.afterColon = false
        state.isComputedKey = false
        callback(word, pos, state, src)
        pos = j
        continue
      }

      callback(word, pos, state, src)
      pos = j
      continue
    }

    callback(ch, pos, state, src)
    pos++
  }

  return state
}

export type BracketCallback = (
  ch: string,
  pos: number,
  state: SimpleBracketState
) => { continue: false; pos?: number } | void

export function scanBracketDepthBackward(
  src: string,
  callback: BracketCallback,
  startPos?: number
): SimpleBracketState {
  const state: SimpleBracketState = {
    braceDepth: 0,
    parenDepth: 0,
    bracketDepth: 0,
    inString: null
  }

  let pos = startPos !== undefined ? startPos : src.length - 1
  while (pos >= 0) {
    const ch = src[pos]

    if (state.inString) {
      if (ch === state.inString && !isEscaped(src, pos)) {
        state.inString = null
        pos--
        continue
      }
      pos--
      continue
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      state.inString = ch
      pos--
      continue
    }

    if (ch === '{') {
      state.braceDepth--
    } else if (ch === '}') {
      state.braceDepth++
    } else if (ch === '(') {
      state.parenDepth--
    } else if (ch === ')') {
      state.parenDepth++
    } else if (ch === '[') {
      state.bracketDepth--
    } else if (ch === ']') {
      state.bracketDepth++
    }

    const result = callback(ch, pos, state)
    if (result !== undefined && !result.continue) {
      return state
    }

    pos--
  }

  return state
}
