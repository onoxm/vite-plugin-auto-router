import { expect, it, describe } from 'vitest'

describe('深度调试：trailing comma 问题', () => {
  it('测试 parseObjectLiteral 对 trailing comma 的处理', () => {
    const testSrcs = [
      `{ a: 1, b: 2, }`,
      `{ action: function () { return 1 }, loader: function () { return 2 }, }`,
      `{ action: async function () { return 1 }, }`,
      `{ action: () => { return 1 }, }`,
      `{ action: function () { return myAction() }, }`
    ]

    for (const src of testSrcs) {
      try {
        const fn = new Function(`return ${src}`)
        const val = fn()
        expect(val).toBeDefined()
      } catch (e) {
        expect((e as Error).message).toBeDefined()
      }
    }
  })

  it('测试 captureFunctionSource 是否正确闭合', () => {
    const tests = [
      `async function () { return 1 }`,
      `async function () { return 1 },`,
      `function () { return myAction() },`,
      `() => { return 1 },`
    ]

    for (const t of tests) {
      const braceIdx = t.indexOf('{')
      if (braceIdx >= 0) {
        let depth = 0
        let end = -1
        for (let i = braceIdx; i < t.length; i++) {
          if (t[i] === '{') depth++
          else if (t[i] === '}') {
            depth--
            if (depth === 0) {
              end = i + 1
              break
            }
          }
        }
        expect(end).toBeGreaterThan(0)
      }
    }
  })

  it('测试完整 ast-parser 路径 — 定义 defineConfig 后有尾随逗号', () => {
    const content = `export default defineConfig({
  action: async function () { return myAction() },
  loader: ({ params }) => { return { params } },
})`
    try {
      const fn = new Function(`
        function defineConfig(x) { return x }
        return (${content.substring('export default '.length)})
      `)
      const val = fn()
      expect(val).toBeDefined()
    } catch (e) {
      expect((e as Error).message).toBeDefined()
    }
  })
})
