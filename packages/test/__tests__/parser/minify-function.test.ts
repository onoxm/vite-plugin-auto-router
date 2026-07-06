import { describe, expect, it } from 'vitest'
import { parseConfigContent } from '../../../plugin/src/parser'
import { minifyFunctionSource } from '../../../plugin/src/utils/minify-function'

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
    const action = minifyFunctionSource(unwrap(result!.value!.action))
    const loader = minifyFunctionSource(unwrap(result!.value!.loader))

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
    const output = minifyFunctionSource(unwrap(result!.value!.loader))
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
    const output = minifyFunctionSource(unwrap(result!.value!.action))
    expect(output).toContain('if (true) {')
    expect(output).toContain('console.log(1);')
    expect(output).toContain("return 'ok';")
    expect(output).not.toContain('\n')
  })

  it('字符串字面量内的多空格应保留', () => {
    const input = `function () {
  const a = 'hello   world'
  return a
}`
    const output = minifyFunctionSource(input)
    expect(output).toBe("function () { const a = 'hello   world'; return a; }")
  })

  it('模板字符串内的多空格应保留', () => {
    const input = 'function () {\n  const a = `hello   world`\n  return a\n}'
    const output = minifyFunctionSource(input)
    expect(output).toBe('function () { const a = `hello   world`; return a; }')
  })

  it('行注释不会吞没下一行代码', () => {
    const input = `function () {
  const a = 1 // comment
  return a
}`
    const output = minifyFunctionSource(input)
    expect(output).toBe('function () { const a = 1; return a; }')
  })

  it('字符串内的 // 不被当作行注释', () => {
    const input = `function () {
  const url = 'http://example.com'
  return url
}`
    const output = minifyFunctionSource(input)
    expect(output).toBe(
      "function () { const url = 'http://example.com'; return url; }"
    )
  })

  it('字符串内的转义引号不终止字符串', () => {
    const input = `function () {
  return 'it\\'s ok'
}`
    const output = minifyFunctionSource(input)
    expect(output).toBe("function () { return 'it\\'s ok'; }")
  })

  it('字符串内的转义反斜杠加引号正确终止字符串', () => {
    const input = `function () {
  const a = 'path\\\\'
  const b = 'end'
  return a + b
}`
    const output = minifyFunctionSource(input)
    expect(output).toBe(
      "function () { const a = 'path\\\\'; const b = 'end'; return a + b; }"
    )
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

describe('minify function source - IIFE 分号', () => {
  it('多行普通函数 IIFE 后应添加分号', () => {
    const src = `({ params }) => {
      const abc = { id: params.id }
      ;(function () {
        console.log(123)
      })()
      return abc
    }`
    const result = minifyFunctionSource(src)
    expect(result).toContain('})();')
    expect(result).not.toContain('})() return')
  })

  it('单行箭头函数 IIFE 后应添加分号', () => {
    const src = `({ params }) => {
      const abc = { id: params.id }
      ;(() => console.log(123))()
      return abc
    }`
    const result = minifyFunctionSource(src)
    expect(result).toContain('))();')
    expect(result).not.toContain('))() return')
  })

  it('多个 IIFE 混合使用时都应添加分号', () => {
    const src = `({ params }) => {
      const abc = { id: params.id }
      xyz()
      ;(() => console.log(123))()
      ;(function () {
        console.log(456)
      })()
      return abc
    }`
    const result = minifyFunctionSource(src)
    expect(result).toContain('))();')
    expect(result).toContain('})();')
    expect(result).not.toContain('})() return')
  })
})
