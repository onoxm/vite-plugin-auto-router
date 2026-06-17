import { describe, expect, it } from 'vitest'
import { minifyFunctionSource } from '../../../plugin/src/codegen/minify-function'

describe('修复 autoRouter.tsx:109 问题', () => {
  it('[直接测试] minifyFunctionSource 处理嵌套箭头函数', () => {
    const src = `async function () {
  const abc = () => {
    myAction();
  }
  return abc();
}`
    const result = minifyFunctionSource(src)
    expect(result).toBe(
      'async function () { const abc = () => { myAction(); }; return abc(); }'
    )
  })

  it('[直接测试 2] 内层函数不带分号', () => {
    const src = `async function () {
  const abc = () => {
    myAction()
  }
  return abc()
}`
    const result = minifyFunctionSource(src)
    expect(result).toBe(
      'async function () { const abc = () => { myAction(); }; return abc(); }'
    )
  })
})
