import { describe, it } from 'vitest'
import { parseConfigContent } from '../../../plugin/src/parser'
import { formatFunction } from '../../../plugin/src/utils/helpers'

describe('parseConfigContent + formatFunction 完整流程', () => {
  it('检查 parseConfigContent 返回的 action 字段类型', () => {
    const configContent = `export default defineConfig({
  action: async function () {
    const abc = () => {
      myAction()
    }
    return abc()
  }
})`
    const parsed = parseConfigContent(configContent)

    if (parsed) {
      const cachedFunctions = new Map<string, string>()
      const formatted = formatFunction('test', parsed.value, cachedFunctions)
    }
  })
})
