import { expect, it, describe } from 'vitest'
import { minifyFunctionSource } from '../../../plugin/src/codegen/minify-function'

function localAction() {
  return true
}

describe('完整流程调试', () => {
  it('模拟 config 解析：value.toString() 的格式', () => {
    const action = async function () {
      const abc = () => {
        localAction()
      }
      return abc()
    }
    const str = action.toString()

    const minified = minifyFunctionSource(str)

    expect(minified).toContain('localAction()')
    expect(minified).toContain('return abc();')
  })

  it('手动构造匹配 toString() 格式的字符串', () => {
    const src = `async function () {
      const abc = () => {
        myAction()
      }
      return abc()
    }`
    const result = minifyFunctionSource(src)
    expect(result).toContain('{ myAction(); };')
  })
})
