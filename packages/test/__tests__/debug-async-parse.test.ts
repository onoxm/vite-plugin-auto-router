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

describe('debug parse async functions', () => {
  it('should parse async function action with nested arrow', () => {
    const src = `export default {
  action: async function () {
    const abc = () => {}
    return abc()
  },
  loader: async ({ params }) => await { params }
}`
    const result = parseConfigContent(src)
    const action = unwrap(result!.action)
    const loader = unwrap(result!.loader)

    // 压缩为单行，块体内语句补充分号
    expect(action).toContain('const abc = () => {};')
    expect(action).toContain('return abc();')
    expect(action).not.toContain('\n')

    // 表达式体箭头函数保持原样，不加分号
    expect(loader).toMatch(/await\s*\{\s*params\s*\}/)
    expect(loader).not.toContain(';')

    console.log('action:', action)
    console.log('loader:', loader)
  })

  it('should parse simple async arrow with object return', () => {
    const src = `export default {
  loader: async ({ params }) => await { params }
}`
    const result = parseConfigContent(src)
    const loader = unwrap(result!.loader)
    console.log('Simple loader:', loader)
    expect(loader).toBe('async ({ params }) => await { params }')
  })
})
