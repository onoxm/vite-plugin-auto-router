import { describe, it } from 'vitest'
import { parseConfigContent } from '../../plugin/src/utils/ast-parser'
import { formatFunction } from '../../plugin/src/utils/helpers'

describe('ast-parser + formatFunction 完整流程', () => {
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
    console.log('=== parsed ===')
    console.log(JSON.stringify(parsed, null, 2))
    console.log('=== ===')

    if (parsed) {
      for (const [key, value] of Object.entries(parsed)) {
        console.log(
          `key: ${key}, typeof: ${typeof value}, value: ${String(value).slice(0, 100)}`
        )
      }

      const cachedFunctions = new Map<string, string>()
      const formatted = formatFunction('test', parsed, cachedFunctions)
      console.log('=== formatted ===')
      console.log(JSON.stringify(formatted, null, 2))
      console.log('=== cachedFunctions ===')
      for (const [k, v] of cachedFunctions.entries()) {
        console.log(`${k}: ${v}`)
      }
    }
  })
})
