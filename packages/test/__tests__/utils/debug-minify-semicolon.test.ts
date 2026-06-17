import { describe, expect, it } from 'vitest'
import { minifyFunctionSource } from '../../../plugin/src/codegen/minify-function'

describe('minifyFunctionSource 嵌套箭头函数问题', () => {
  it('嵌套箭头函数体闭合后应该补分号', () => {
    const src = `async function () {
  const abc = () => { myAction(); }
  return abc();
}`

    const result = minifyFunctionSource(src)

    expect(result).toContain('() => { myAction(); };')
    expect(result).not.toContain('} return')
  })
})
