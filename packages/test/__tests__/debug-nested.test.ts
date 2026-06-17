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

describe('复杂嵌套块级作用域压缩', () => {
  it('config 解析路径：多级嵌套 if/for/while/try', () => {
    const src = `export default {
  loader: async function ({ params }) {
    if (params.id) {
      console.log('id exists')
      if (params.id.length > 0) {
        return { id: params.id }
      }
    }
    for (let i = 0; i < 3; i++) {
      if (i === 2) {
        return { index: i }
      }
    }
    while (true) {
      break
    }
    try {
      const data = fetch('/api')
      return { data }
    } catch (e) {
      console.error(e)
      return { error: true }
    }
  }
}`
    const result = parseConfigContent(src)
    const output = unwrap(result!.loader)
    console.log('output:', output)

    expect(output).toContain('if (params.id) {')
    expect(output).toContain("console.log('id exists');")
    expect(output).toContain('for (let i = 0; i < 3; i++) {')
    expect(output).toContain('while (true) {')
    expect(output).toContain('try {')
    expect(output).toContain('} catch (e) {')
    expect(output).not.toContain('\n')
  })

  it('config 解析路径：嵌套箭头函数和匿名函数', () => {
    const src = `export default {
  action: async function () {
    const handler = (x) => {
      if (x > 0) {
        return x * 2
      }
      return 0
    }
    const list = [1, 2, 3].map(function (n) {
      if (n % 2 === 0) {
        return n + 1
      }
      return n
    })
    return { handler: handler(5), list }
  }
}`
    const result = parseConfigContent(src)
    const output = unwrap(result!.action)
    console.log('nested-funcs:', output)

    expect(output).toContain('const handler = (x) => {')
    expect(output).toContain('[1, 2, 3].map(function (n) {')
    expect(output).not.toContain('\n')
  })

  it('helpers 路径：minifyFunctionSource 处理复杂嵌套', () => {
    const rawFn = `async function () {
  if (true) {
    const a = () => {
      return 1
    }
    if (a() > 0) {
      return { ok: true }
    }
  }
  for (let i = 0; i < 10; i++) {
    if (i === 5) {
      break
    }
  }
  try {
    throw new Error('x')
  } catch (e) {
    console.error(e)
  } finally {
    return { done: true }
  }
}`
    const output = minifyFunctionSource(rawFn)
    console.log('helpers:', output)

    expect(output).toContain('const a = () => {')
    expect(output).toContain('try {')
    expect(output).toContain('} finally {')
    expect(output).not.toContain('\n')
  })

  it('helpers 路径：表达式体箭头函数不被误加分号', () => {
    const arrowExpr = `async ({ params }) => await { params }`
    const output = minifyFunctionSource(arrowExpr)
    console.log('arrow-expr:', output)
    expect(output).toBe('async ({ params }) => await { params }')
    expect(output).not.toContain(';')
  })

  it('helpers 路径：简单块体函数', () => {
    const simple = `function () {
  const a = 1
  return a
}`
    const output = minifyFunctionSource(simple)
    console.log('simple:', output)
    expect(output).toBe('function () { const a = 1; return a; }')
  })
})
