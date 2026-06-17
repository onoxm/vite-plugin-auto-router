import { describe, expect, it } from 'vitest'
import { parseConfigContent } from '../../plugin/src/utils/ast-parser'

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

describe('函数体内部的跨文件依赖引用', () => {
  it('函数体调用外部 import 的函数 —— 依赖会丢失', () => {
    const src = `import { defineConfig } from '@/router/autoRouter'
import { myAction } from './utils'

export default defineConfig({
  loader: ({ params }) => {
    myAction()
    return { params }
  }
})`
    const result = parseConfigContent(src)
    const loader = unwrap(result?.loader)
    console.log('loader fn body:', loader)
    // 问题：函数体里确实保留了 myAction() 调用，但 import 语句完全丢失了
    // 生成的 autoRouter.tsx 中没有 `import { myAction } from './utils'`
    // 运行时会报 ReferenceError: myAction is not defined
    expect(loader).toContain('myAction()')
    // 但 parseConfigContent 不会返回任何 import 信息
    console.log('result keys:', Object.keys(result || {}))
    // 结果里只有 loader，没有 import 信息 → 依赖丢失
  })

  it('对比：函数体只用当前作用域的参数/字面量 —— 能正常工作', () => {
    const src = `export default {
  loader: ({ params }) => {
    const id = 1
    return { id, params }
  }
}`
    const result = parseConfigContent(src)
    const loader = unwrap(result?.loader)
    console.log('self-contained loader:', loader)
    // 这个没问题——函数体内只用当前作用域有的东西
    expect(loader).toContain('({ params })')
    expect(loader).toContain('return')
  })

  it('import 语句本身对 AST 解析是透明的（完全被忽略）', () => {
    const src1 = `import { x } from './lib'

export default {
  loader: async function ({ params }) {
    return { params }
  }
}`
    const src2 = `export default {
  loader: async function ({ params }) {
    return { params }
  }
}`
    const r1 = parseConfigContent(src1)
    const r2 = parseConfigContent(src2)
    console.log('with import:', unwrap(r1?.loader))
    console.log('without import:', unwrap(r2?.loader))
    // 两者结果完全相同——import 被完全忽略，不影响也不被记录
    expect(unwrap(r1?.loader)).toBe(unwrap(r2?.loader))
  })
})
