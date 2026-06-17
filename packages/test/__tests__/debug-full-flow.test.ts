import { expect, it, describe } from 'vitest'
import { minifyFunctionSource } from '../plugin/src/utils/helpers'

describe('完整流程调试', () => {
  it('模拟 config 解析：value.toString() 的格式', () => {
    const action = async function () {
      const abc = () => {
        myAction()
      }
      return abc()
    }
    const str = action.toString()
    console.log('=== toString() ===')
    console.log(str)
    console.log('=== ===')

    const minified = minifyFunctionSource(str)
    console.log('minified:', minified)

    expect(minified).toContain('{ myAction(); };')
  })

  it('手动构造匹配 toString() 格式的字符串', () => {
    // Function.prototype.toString() 在 Node.js/V8 中的输出格式
    const src = `async function () {
      const abc = () => {
        myAction()
      }
      return abc()
    }`
    const result = minifyFunctionSource(src)
    console.log('手动格式:', result)
    expect(result).toContain('{ myAction(); };')
  })
})
