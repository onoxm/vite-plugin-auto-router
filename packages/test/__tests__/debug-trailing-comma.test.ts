import { expect, it, describe } from 'vitest'

describe('深度调试：trailing comma 问题', () => {
  it('测试 parseObjectLiteral 对 trailing comma 的处理', () => {
    // 直接调用 ast-parser 的内部函数
    const testSrcs = [
      // 1. 简单对象 + trailing comma
      `{ a: 1, b: 2, }`,
      // 2. 函数值 + trailing comma
      `{ action: function () { return 1 }, loader: function () { return 2 }, }`,
      // 3. 异步函数
      `{ action: async function () { return 1 }, }`,
      // 4. 箭头函数
      `{ action: () => { return 1 }, }`,
      // 5. 带 call 的函数
      `{ action: function () { return myAction() }, }`
    ]

    for (const src of testSrcs) {
      console.log(`\n=== 测试: ${src} ===`)
      // 用 Function 构造器看看 JS 能不能解析
      try {
        const fn = new Function(`return ${src}`)
        const val = fn()
        console.log('  JS 解析:', 'OK', Object.keys(val))
      } catch (e) {
        console.log('  JS 解析: FAIL', (e as Error).message)
      }
    }
  })

  it('测试 captureFunctionSource 是否正确闭合', () => {
    // 测试：在 "action: async function () { return myAction() }," 中
    // captureFunctionSource 应该正确识别到 } 位置
    // 让我们手动模拟 ast-parser 的函数源捕获
    const tests = [
      `async function () { return 1 }`,
      `async function () { return 1 },`,
      `function () { return myAction() },`,
      `() => { return 1 },`
    ]

    for (const t of tests) {
      console.log(`\n测试函数: "${t}"`)
      // 找到 function 关键字起始
      const braceIdx = t.indexOf('{')
      if (braceIdx >= 0) {
        // 简单的括号匹配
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
        console.log(
          `  匹配的 } 在位置 ${end}，函数体: "${t.substring(0, end)}"`
        )
        console.log(`  之后内容: "${t.substring(end)}"`)
      }
    }
  })

  it('测试完整 ast-parser 路径 — 定义 defineConfig 后有尾随逗号', () => {
    // 这正是 lib/[id].config.ts 的简化版
    const content = `export default defineConfig({
  action: async function () { return myAction() },
  loader: ({ params }) => { return { params } },
})`
    // 用 Function 验证语法
    try {
      const fn = new Function(`
        function defineConfig(x) { return x }
        return (${content.substring('export default '.length)})
      `)
      const val = fn()
      console.log('JS 原生解析：OK，keys:', Object.keys(val))
    } catch (e) {
      console.log('JS 原生解析：FAIL', (e as Error).message)
    }
  })
})
