import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_KEEP_HOME,
  DEFAULT_KEEP_ROOT,
  DEFAULT_LAZY
} from '../../../plugin/src/utils/constants'

/**
 * 契约：插件选项的默认值只有一处登记（`utils/constants.ts`）。
 *
 * `vite-plugin/types.ts` 的 JSDoc `@default` 是**文档性**登记（P5-6 已逐个核对过），
 * 而 `core/generate-routes-file.ts` 曾经又用字面量写了第三份
 * （`keepHome = false` / `keepRoot = false` / `lazy = true`）。
 * 三处并存时改 `DEFAULT_LAZY` 不会影响 `generateRoutesTemplate` —— 而 HMR 重建与单测
 * 走的正是这条路径；更糟的是没有任何用例会发现（三处取值当时恰好一致）。
 * 这里把「字面量默认值」钉成禁止项。
 */
describe('契约：插件默认值只有一处来源', () => {
  const srcDir = fileURLToPath(new URL('../../../plugin/src', import.meta.url))
  const target = path.join(srcDir, 'core', 'generate-routes-file.ts')

  it('目标文件确实被读到（防空集断言）', () => {
    expect(fs.existsSync(target)).toBe(true)
    expect(fs.readFileSync(target, 'utf8').length).toBeGreaterThan(200)
  })

  it('默认值引用 DEFAULT_* 常量而不是字面量', () => {
    const content = fs.readFileSync(target, 'utf8')

    for (const name of [
      'DEFAULT_KEEP_HOME',
      'DEFAULT_KEEP_ROOT',
      'DEFAULT_LAZY'
    ]) {
      expect(content).toContain(name)
    }

    expect(content).not.toMatch(/keepHome\s*=\s*(?:false|true)/)
    expect(content).not.toMatch(/keepRoot\s*=\s*(?:false|true)/)
    expect(content).not.toMatch(/lazy\s*=\s*(?:false|true)/)
  })

  it('常量本身存在且取值与文档一致', () => {
    expect(DEFAULT_KEEP_HOME).toBe(false)
    expect(DEFAULT_KEEP_ROOT).toBe(false)
    expect(DEFAULT_LAZY).toBe(true)
  })
})
