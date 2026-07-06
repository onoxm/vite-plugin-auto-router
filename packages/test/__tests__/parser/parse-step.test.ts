import { describe, it } from 'vitest'
import { parseConfigContent } from '../../../plugin/src/parser'

describe('手动模拟 parseObjectLiteral', () => {
  it('测试各种 trailing comma 场景', () => {
    const testCases = [
      `export default { a: 1, }`,
      `export default { a: 1, b: 2, }`,
      `export default { action: function () { return 1 }, }`,
      `export default { action: async function () { return 1 }, }`,
      `export default defineConfig({ a: 1, })`,
      `export default defineConfig({ action: function () { return 1 }, })`,
      `export default defineConfig({
  action: async function () { return 1 },
  loader: function () { return 2 },
})`
    ]

    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i]
      const result = parseConfigContent(tc)
    }
  })

  it('测试最简化的 trailing comma', () => {
    const tests = [
      `export default defineConfig({ action: function () { return 1 } })`,
      `export default defineConfig({ action: function () { return 1 }, })`,
      `export default defineConfig({ a: 1, b: 2, })`
    ]
    for (const t of tests) {
      const result = parseConfigContent(t)
    }
  })
})
