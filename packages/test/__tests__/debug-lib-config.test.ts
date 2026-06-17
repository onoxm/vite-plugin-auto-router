import { describe, it } from 'vitest'
import { parseConfigContent } from '../../plugin/src/utils/ast-parser'

describe('调试：lib config 解析失败', () => {
  it('直接解析 lib config 的内容', () => {
    const content = `import { defineConfig } from '@/router/autoRouter'
import { myAction, myLoader } from "../../utils";

export default defineConfig({
  action: async function () {
    return myAction()
  },
  loader: ({ params }) => {
    myLoader();
    return { params };
  },
});`

    const result = parseConfigContent(content)
    console.log('=== parseConfigContent result ===')
    console.log('result is null?', result === null)
    console.log('result:', result)
    if (result) {
      const imp = (result as any)._imports
      console.log('_imports:', imp)
      const keys = Object.keys(result)
      console.log('enumerable keys:', keys)
    }
  })

  it('简化测试：尾随逗号的对象字面量', () => {
    const content = `export default defineConfig({
  action: function () { return 1 },
  loader: function () { return 2 },
})`
    const result = parseConfigContent(content)
    console.log('=== trailing comma test ===')
    console.log('result is null?', result === null)
    console.log('result:', result)
  })

  it('不带尾随逗号', () => {
    const content = `export default defineConfig({
  action: function () { return 1 },
  loader: function () { return 2 }
})`
    const result = parseConfigContent(content)
    console.log('=== no trailing comma test ===')
    console.log('result is null?', result === null)
    console.log('result:', result)
  })

  it('手动检查 ast-parser: findMatchingBracket {', () => {
    const src = `{
  action: function () { return myAction() },
  loader: function () { return myLoader() },
}`
    // 从位置 0 开始找匹配的 }
    let depth = 0
    let inString = false
    for (let i = 0; i < src.length; i++) {
      const ch = src[i]
      if (ch === '"' || ch === "'" || ch === '`') {
        inString = !inString
        continue
      }
      if (!inString && ch === '{') depth++
      if (!inString && ch === '}') {
        depth--
        if (depth === 0) {
          console.log(`找到匹配的 } 在位置 ${i}`)
          console.log(`整个对象内容: ${src.substring(0, i + 1)}`)
          break
        }
      }
    }
  })
})
