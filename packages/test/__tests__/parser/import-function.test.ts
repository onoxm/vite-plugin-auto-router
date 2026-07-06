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

function isCodeFragment(v: unknown): v is { __code: true; source: string } {
  return (
    typeof v === 'object' &&
    v !== null &&
    (v as { __code?: unknown }).__code === true
  )
}

describe('跨文件 import 函数的解析行为', () => {
  it('函数从别处 import（在对象字面量中直接引用标识符）', () => {
    const src = `import { sharedAction, sharedLoader } from './shared'

export default {
  action: sharedAction,
  loader: sharedLoader
}`
    const result = parseConfigContent(src)
    const action = unwrap(result?.value?.action)
    expect(isCodeFragment(result?.value?.action)).toBe(true)
  })

  it('函数从别处 import（通过 defineConfig 包装）', () => {
    const src = `import { sharedAction } from './shared'

const config = {
  action: sharedAction
}

export default config`
    const result = parseConfigContent(src)
    const action = unwrap(result?.value?.action)
    expect(isCodeFragment(result?.value?.action)).toBe(true)
    expect(action).toBe('sharedAction')
  })

  it('对比：函数在当前文件内联定义', () => {
    const src = `export default {
  action: async function () {
    return 1
  },
  loader: async ({ params }) => await { params }
}`
    const result = parseConfigContent(src)
    const action = unwrap(result?.value?.action)
    const loader = unwrap(result?.value?.loader)
    expect(action).toContain('async function')
    expect(loader).toContain('await')
  })

  it('函数在当前文件内顶层定义，再被对象引用', () => {
    const src = `const myAction = async function () {
  const a = 1
  return a
}

export default {
  action: myAction
}`
    const result = parseConfigContent(src)
    const action = unwrap(result?.value?.action)
    expect(action).toBe('myAction')
  })
})
