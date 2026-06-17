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

function isCodeFragment(v: unknown): v is { __code: true; source: string } {
  return (
    typeof v === 'object' &&
    v !== null &&
    (v as { __code?: unknown }).__code === true
  )
}

describe('跨文件 import 函数的解析行为', () => {
  it('函数从别处 import（在对象字面量中直接引用标识符）', () => {
    // 模拟 config 文件内容：import 别的文件中的函数，然后在对象中引用
    const src = `import { sharedAction, sharedLoader } from './shared'

export default {
  action: sharedAction,
  loader: sharedLoader
}`
    const result = parseConfigContent(src)
    console.log('import case result:', result)

    // AST 解析只能看到标识符——无法获取函数源码
    // result.action 应该是 CodeFragment 对象包装的标识符名
    const action = unwrap(result?.action)
    console.log('action value:', action)
    // 无法获取函数源码——只能拿到标识符本身
    expect(isCodeFragment(result?.action)).toBe(true)
  })

  it('函数从别处 import（通过 defineConfig 包装）', () => {
    const src = `import { sharedAction } from './shared'

const config = {
  action: sharedAction
}

export default config`
    const result = parseConfigContent(src)
    console.log('defineConfig import case:', result)
    // 顶层变量 config 是对象字面量，会被展开，但 sharedAction 被包装为 CodeFragment
    const action = unwrap(result?.action)
    console.log('action value:', action)
    expect(isCodeFragment(result?.action)).toBe(true)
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
    const action = unwrap(result?.action)
    const loader = unwrap(result?.loader)
    console.log('inline action:', action)
    console.log('inline loader:', loader)
    // 内联定义的函数能拿到完整源码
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
    const action = unwrap(result?.action)
    console.log('top-level ref action:', action)
    // ⚠️ parseObjectLiteral 内部的 parseAnyValue 不会查 topLevelVars
    // 所以 `action: myAction` 只会拿到标识符名 "myAction"，不会解析变量初始化值
    expect(action).toBe('myAction')
  })
})
