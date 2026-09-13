import { describe, expect, it } from 'vitest'
import { scanWithState } from '../../../plugin/src/utils/scan-state'

/** 记录指定 token 被回调时的 `state.inString` */
const modeOf = (source: string, target: string): Array<string | null> => {
  const modes: Array<string | null> = []
  scanWithState(source, (token, _pos, state) => {
    if (token === target) modes.push(state.inString)
  })
  return modes
}

describe('utils/scan-state', () => {
  describe('ScannerState.inString', () => {
    it('代码中的 inString 为 null', () => {
      const modes: Array<string | null> = []
      scanWithState('callback(name)', (_token, _pos, state) => {
        modes.push(state.inString)
      })
      expect(modes.every(mode => mode === null)).toBe(true)
    })

    it('字符串字面量内部的 inString 为对应定界符', () => {
      const seen: Array<string | null> = []
      scanWithState('call(a, \'b\', "c", `d`)', (token, _pos, state) => {
        if (token === 'a' || token === 'b' || token === 'c' || token === 'd') {
          seen.push(state.inString)
        }
      })
      expect(seen).toEqual([null, "'", '"', '`'])
    })

    it('模板字面量的插值表达式按代码处理', () => {
      // 字面量文本 'a' / 'c' 在字符串内，插值中的 'b' 在代码中
      expect(modeOf('`a${b}c`', 'a')).toEqual(['`'])
      expect(modeOf('`a${b}c`', 'b')).toEqual([null])
      expect(modeOf('`a${b}c`', 'c')).toEqual(['`'])
    })

    it('插值表达式的标识符按整词回调', () => {
      const tokens: string[] = []
      scanWithState('`a${value}c`', token => {
        tokens.push(token)
      })
      expect(tokens).toEqual(['`', 'a', '$', '{', 'value', '}', 'c', '`'])
    })

    it('插值内的花括号按普通代码解析', () => {
      const seen: Array<{ braceDepth: number; inObjectKey: boolean }> = []
      scanWithState('`${fn({ a })}`', (token, _pos, state) => {
        if (token === 'a') {
          seen.push({
            braceDepth: state.braceDepth,
            inObjectKey: state.inObjectKey
          })
        }
      })
      expect(seen).toEqual([{ braceDepth: 1, inObjectKey: true }])
    })

    it('转义的 \\${ 不开启插值', () => {
      expect(modeOf('`\\${a}`', 'a')).toEqual(['`'])
    })

    it('插值结束后回到模板字面量文本', () => {
      expect(modeOf('`${a}-b`', 'b')).toEqual(['`'])
    })
  })
})
