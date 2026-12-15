import { describe, expect, it } from 'vitest'
import { parseConfigContent } from '../../../plugin/src/parser'
import { minifyFunctionSource } from '../../../plugin/src/parser/minify-function'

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

/**
 * 逐行处理时若不带「进入本行时是否已处于字符串内部」的状态，跨行模板字面量会被
 * 当成代码：其中的 `//` 被剥掉、行尾还会补上 `;` —— 字符串内容被静默改写。
 */
describe('minify function source - 跨行模板字面量', () => {
  it('模板字面量内的 `//` 与换行原样保留', () => {
    const src = [
      'function () {',
      '  const t = `a',
      '// b',
      'c`',
      '  return t',
      '}'
    ].join('\n')

    expect(minifyFunctionSource(src)).toBe(
      'function () { const t = `a\n// b\nc`; return t; }'
    )
  })

  it('续行的缩进属于字符串内容，不被 trim', () => {
    const src = [
      'function () {',
      '  const t = `a',
      '  // b',
      'c`',
      '  return t',
      '}'
    ].join('\n')

    expect(minifyFunctionSource(src)).toContain('`a\n  // b\nc`')
  })

  it('模板字面量后的语句仍被正确分隔（分号落在闭合反引号之后）', () => {
    const src = [
      'function () {',
      '  const t = `a',
      '// b',
      'c`',
      '  const u = 1',
      '  return t + u',
      '}'
    ].join('\n')

    const result = minifyFunctionSource(src)
    expect(result).toContain('c`; const u = 1;')
    expect(result).toContain('return t + u;')
  })

  it('对象字面量中的跨行模板不被破坏', () => {
    const src = [
      'function () {',
      '  return {',
      '    msg: `x',
      '// y',
      'z`,',
      '    n: 1',
      '  }',
      '}'
    ].join('\n')

    expect(minifyFunctionSource(src)).toBe(
      'function () { return { msg: `x\n// y\nz`, n: 1 }; }'
    )
  })

  it('字符串字面量之外的行注释照常被删除', () => {
    expect(
      minifyFunctionSource('function () {\n  // 注释\n  return 1\n}')
    ).toBe('function () { return 1; }')
  })
})

/**
 * 压缩链路不识别正则字面量时，正则内部的空白会被当成代码空白压掉
 * （`/a  b/` 匹配两个空格，压成 `/a b/` 就换了一个正则），回调也不该改写其内容。
 */
describe('minify function source - 正则字面量', () => {
  it('正则内部的连续空白原样保留', () => {
    expect(minifyFunctionSource('() => /a  b/.test(x)')).toBe(
      '() => /a  b/.test(x)'
    )
  })

  it('块体里的正则同样保留内部空白', () => {
    const src = `function () {
  return /a  b/.test(x)
}`
    expect(minifyFunctionSource(src)).toBe(
      'function () { return /a  b/.test(x); }'
    )
  })

  it('对照：正则里的引号 / 括号 / 花括号不被改写', () => {
    expect(minifyFunctionSource('() => /"/.test(x)')).toBe('() => /"/.test(x)')
    expect(
      minifyFunctionSource('function () { return /(?:a){2}/.test(x) }')
    ).toBe('function () { return /(?:a){2}/.test(x); }')
  })
})
