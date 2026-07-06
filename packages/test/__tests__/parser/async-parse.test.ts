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
    const action = unwrap(result!.value!.action)
    const loader = unwrap(result!.value!.loader)

    expect(action).toContain('const abc = () => {};')
    expect(action).toContain('return abc();')
    expect(action).not.toContain('\n')

    expect(loader).toMatch(/await\s*\{\s*params\s*\}/)
    expect(loader).not.toContain(';')
  })

  it('should parse simple async arrow with object return', () => {
    const src = `export default {
  loader: async ({ params }) => await { params }
}`
    const result = parseConfigContent(src)
    const loader = unwrap(result!.value!.loader)
    expect(loader).toBe('async ({ params }) => await { params }')
  })
})
