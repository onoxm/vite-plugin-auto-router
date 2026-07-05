import { describe, expect, it } from 'vitest'
import { parseConfigContent } from '../../../plugin/src/parser'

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
    const loader = unwrap(result?.value?.loader)
    expect(loader).toContain('myAction()')
  })

  it('对比：函数体只用当前作用域的参数/字面量 —— 能正常工作', () => {
    const src = `export default {
  loader: ({ params }) => {
    const id = 1
    return { id, params }
  }
}`
    const result = parseConfigContent(src)
    const loader = unwrap(result?.value?.loader)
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
    expect(unwrap(r1?.value?.loader)).toBe(unwrap(r2?.value?.loader))
  })
})
