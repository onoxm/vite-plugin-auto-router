import { describe, expect, it } from 'vitest'
import { parseConfigContent } from '../../plugin/src/utils/ast-parser'
import { minifyFunctionSource } from '../../plugin/src/utils/helpers'

function unwrap(s: unknown): string {
  if (typeof s === 'string') return s
  if (
    s &&
    typeof s === 'object' &&
    (s as { __code?: unknown }).__code === true
  ) {
    return (s as { source: string }).source
  }
  return ''
}

describe('minify function source - 单行压缩', () => {
  it('async function 多行应该压缩成一行', () => {
    const src = `export default {
  action: async function () {
    const abc = () => {}
    return abc()
  },
  loader: async ({ params }) => await { params }
}`
    const result = parseConfigContent(src)
    const action = minifyFunctionSource(unwrap(result!.action))
    const loader = minifyFunctionSource(unwrap(result!.loader))
    console.log('action:', action)
    console.log('loader:', loader)

    expect(action).toBe(
      'async function () { const abc = () => {}; return abc(); }'
    )
    expect(loader).toBe('async ({ params }) => await { params }')
  })

  it('普通函数多行压缩', () => {
    const src = `export default {
  loader: function ({ params }) {
    const a = 1
    return a
  }
}`
    const result = parseConfigContent(src)
    const output = minifyFunctionSource(unwrap(result!.loader))
    console.log('result:', output)
    expect(output).toBe('function ({ params }) { const a = 1; return a; }')
  })

  it('嵌套块正确处理', () => {
    const src = `export default {
  action: function () {
    if (true) {
      console.log(1)
    }
    return 'ok'
  }
}`
    const result = parseConfigContent(src)
    const output = minifyFunctionSource(unwrap(result!.action))
    console.log('nested:', output)
    expect(output).toContain('if (true) {')
    expect(output).toContain('console.log(1);')
    expect(output).toContain("return 'ok';")
    expect(output).not.toContain('\n')
  })
})

describe('helpers minifyFunctionSource 独立测试', () => {
  it('简单块体', () => {
    const input = `function () {
  const a = 1
  return a
}`
    const output = minifyFunctionSource(input)
    expect(output).toBe('function () { const a = 1; return a; }')
  })

  it('表达式体箭头函数不加分号', () => {
    const input = `async ({ params }) => await { params }`
    const output = minifyFunctionSource(input)
    expect(output).toBe('async ({ params }) => await { params }')
  })
})
