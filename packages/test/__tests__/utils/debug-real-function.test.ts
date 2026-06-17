import { describe, expect, it } from 'vitest'
import { minifyFunctionSource } from '../../../plugin/src/codegen/minify-function'

describe('minifyFunctionSource 完整流程测试', () => {
  it('模拟真实场景：从 ast-parser 提取的 action 函数', () => {
    const action = async function () {
      const abc = () => {
        myAction()
      }
      return abc()
    }

    const functionStr = action.toString()
    const minified = minifyFunctionSource(functionStr)

    expect(minified).toContain('}')
    expect(minified).not.toContain('} return')
  })
})

function myAction() {}
