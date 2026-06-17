import { describe, expect, it } from 'vitest'
import { minifyFunctionSource } from '../../plugin/src/utils/helpers'

describe('minifyFunctionSource 完整流程测试', () => {
  it('模拟真实场景：从 ast-parser 提取的 action 函数', () => {
    // 注意：parseConfigContent 内部保存的函数经过 value.toString()
    // 让我们用 real function 测试
    const action = async function () {
      const abc = () => {
        myAction()
      }
      return abc()
    }

    const functionStr = action.toString()
    console.log('=== function.toString() ===')
    console.log(functionStr)
    console.log('=== 压缩结果 ===')
    const minified = minifyFunctionSource(functionStr)
    console.log(minified)
    console.log('=== 结束 ===')

    expect(minified).toContain('}')
    expect(minified).not.toContain('} return')
  })
})

function myAction() {}
