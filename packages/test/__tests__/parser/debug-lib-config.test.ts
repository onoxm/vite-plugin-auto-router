import { describe, it } from 'vitest'
import { parseConfigContent } from '../../../plugin/src/parser'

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
  })

  it('简化测试：尾随逗号的对象字面量', () => {
    const content = `export default defineConfig({
  action: function () { return 1 },
  loader: function () { return 2 },
})`
    const result = parseConfigContent(content)
  })

  it('不带尾随逗号', () => {
    const content = `export default defineConfig({
  action: function () { return 1 },
  loader: function () { return 2 }
})`
    const result = parseConfigContent(content)
  })
})
