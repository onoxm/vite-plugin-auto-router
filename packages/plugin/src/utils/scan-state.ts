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
}

export interface SimpleBracketState {
  braceDepth: number
  parenDepth: number
  bracketDepth: number
  inString: '"' | "'" | '`' | null
}

export function createScannerState(): ScannerState {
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
    inDestructuring: false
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

export function scanWithState(
  src: string,
  callback: StateTransitionCallback,
  startPos = 0
): ScannerState {
  const state = createScannerState()
  let pos = startPos
  let inString: '"' | "'" | '`' | null = null

  while (pos < src.length) {
    const ch = src[pos]

    if (inString) {
      callback(ch, pos, state, src)
      if (ch === '\\' && pos + 1 < src.length) {
        callback(src[pos + 1], pos + 1, state, src)
        pos += 2
        continue
      }
      if (ch === inString) {
        inString = null
        pos++
        continue
      }
      pos++
      continue
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      callback(ch, pos, state, src)
      inString = ch
      pos++
      continue
    }

    if (ch === '(') {
      state.parenDepth++
      if (state.seenArrow) {
        state.seenArrow = false
      } else if (!state.inParamList) {
        let k = pos - 1
        while (k >= 0 && /\s/.test(src[k])) k--

        if (k >= 0 && src[k] === '>') {
          state.inParamList = true
        } else if (k >= 0 && src[k] === '{') {
          let m = k - 1
          while (m >= 0 && /\s/.test(src[m])) m--
          if (m >= 0 && src[m] === '>') {
            state.inParamList = true
          }
        } else if (k < 0) {
          state.inParamList = true
        } else {
          let wordStart = k
          while (wordStart >= 0 && /[a-zA-Z0-9_$]/.test(src[wordStart]))
            wordStart--
          const prevWord = src.slice(wordStart + 1, k + 1)

          if (prevWord === 'function' || prevWord === 'new') {
            state.inParamList = true
          } else if (/[a-zA-Z0-9_$]/.test(src[k])) {
            let funcStart = wordStart
            while (funcStart >= 0 && /\s/.test(src[funcStart])) funcStart--

            if (funcStart >= 0) {
              let funcWordStart = funcStart
              while (
                funcWordStart >= 0 &&
                /[a-zA-Z0-9_$]/.test(src[funcWordStart])
              )
                funcWordStart--
              const funcWord = src.slice(funcWordStart + 1, funcStart + 1)

              if (funcWord === 'function') {
                state.inParamList = true
              }
            }
          }
        }
      }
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
      state.braceDepth++
      let k = pos - 1
      while (k >= 0 && /\s/.test(src[k])) k--
      const beforeBrace = k >= 0 ? src[k] : ''

      let isArrowFunctionBody = false
      if (beforeBrace === '>') {
        isArrowFunctionBody = true
      }

      let isArrowReturnObject = false
      if (beforeBrace === '(') {
        let m = k - 1
        while (m >= 0 && /\s/.test(src[m])) m--
        if (m >= 0 && src[m] === '>') {
          isArrowReturnObject = true
        }
      }

      let isParamDestructure = false
      if (!isArrowFunctionBody && !isArrowReturnObject && state.inParamList) {
        isParamDestructure = true
        state.inDestructuring = true
      }

      let isFunctionBody = false
      if (!isArrowFunctionBody && !isArrowReturnObject && !isParamDestructure) {
        if (beforeBrace === ')') {
          isFunctionBody = true
        }
      }

      if (!isArrowFunctionBody && !isParamDestructure && !isFunctionBody) {
        state.objectDepths.add(state.braceDepth)
        state.inObjectKey = true
        state.afterColon = false
        state.isComputedKey = false
      } else {
        state.inObjectKey = false
        state.afterColon = false
        state.isComputedKey = false
      }
      callback(ch, pos, state, src)
      pos++
      continue
    }

    if (ch === '}') {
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

    if (/[a-zA-Z0-9_$]/.test(ch)) {
      let j = pos
      while (j < src.length && /[a-zA-Z0-9_$]/.test(src[j])) j++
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

export function scanBracketDepthForward(
  src: string,
  callback: BracketCallback,
  startPos = 0
): SimpleBracketState {
  const state: SimpleBracketState = {
    braceDepth: 0,
    parenDepth: 0,
    bracketDepth: 0,
    inString: null
  }

  let pos = startPos
  while (pos < src.length) {
    const ch = src[pos]

    if (state.inString) {
      if (ch === '\\' && pos + 1 < src.length) {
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
      state.inString = ch
      pos++
      continue
    }

    if (ch === '{') {
      state.braceDepth++
    } else if (ch === '}') {
      state.braceDepth--
    } else if (ch === '(') {
      state.parenDepth++
    } else if (ch === ')') {
      state.parenDepth--
    } else if (ch === '[') {
      state.bracketDepth++
    } else if (ch === ']') {
      state.bracketDepth--
    }

    const result = callback(ch, pos, state)
    if (result !== undefined && !result.continue) {
      return state
    }

    pos++
  }

  return state
}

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
      if (ch === '\\' && pos - 1 >= 0) {
        pos -= 2
        continue
      }
      if (ch === state.inString) {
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
