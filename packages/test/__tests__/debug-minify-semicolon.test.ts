import { describe, expect, it } from 'vitest'
import { minifyFunctionSource } from '../../plugin/src/utils/helpers'

describe('minifyFunctionSource 嵌套箭头函数问题', () => {
  it('嵌套箭头函数体闭合后应该补分号', () => {
    // 模拟从用户 config 解析出的 action 函数体
    const src = `async function () {
  const abc = () => { myAction(); }
  return abc();
}`

    const result = minifyFunctionSource(src)
    console.log('=== 压缩结果 ===')
    console.log(result)
    console.log('=== 结束 ===')

    // 正确的应该是：
    // async function () { const abc = () => { myAction(); }; return abc(); }
    expect(result).toContain('() => { myAction(); };')
    // 必须确保 } 和 return 之间有分号分隔
    expect(result).not.toContain('} return')
  })
})
