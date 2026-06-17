import { describe, it } from 'vitest'
import { parseConfigContent } from '../plugin/src/utils/ast-parser'

describe('手动模拟 parseObjectLiteral', () => {
  it('测试各种 trailing comma 场景', () => {
    const testCases = [
      // 简单值 + 尾随逗号
      `export default { a: 1, }`,
      `export default { a: 1, b: 2, }`,
      // 函数值 + 尾随逗号
      `export default { action: function () { return 1 }, }`,
      `export default { action: async function () { return 1 }, }`,
      // defineConfig 包装 + 尾随逗号
      `export default defineConfig({ a: 1, })`,
      `export default defineConfig({ action: function () { return 1 }, })`,
      `export default defineConfig({
  action: async function () { return 1 },
  loader: function () { return 2 },
})`
    ]

    console.log('\n=== trailing comma 测试 ===\n')
    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i]
      const result = parseConfigContent(tc)
      const status = result === null ? 'FAIL' : 'OK'
      const keys = result ? Object.keys(result as any) : []
      console.log(`  [${i}] ${status}: ${JSON.stringify(keys)}`)
    }
  })

  it('测试最简化的 trailing comma', () => {
    // 最小复现
    const tests = [
      // 先看不带 trailing comma 是否工作
      `export default defineConfig({ action: function () { return 1 } })`,
      `export default defineConfig({ action: function () { return 1 }, })`,
      `export default defineConfig({ a: 1, b: 2, })`
    ]
    for (const t of tests) {
      const result = parseConfigContent(t)
      console.log(
        result === null ? 'FAIL' : 'OK',
        ':',
        t.replace(/\s+/g, ' ').trim()
      )
    }
  })
})
