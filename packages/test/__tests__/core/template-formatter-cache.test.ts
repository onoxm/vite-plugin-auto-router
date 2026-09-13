import { describe, expect, it } from 'vitest'
import { formatReactTemplate } from '../../../plugin/src/core/template-formatter'
import type { CachedRoute } from '../../../plugin/src/core/scanner'

/**
 * 正则缓存（模块内 LruMap，上限 50 条）的行为约束。
 *
 * 注意：缓存 key 目前是 `keys.join('|')`（**不是**哈希）。
 * 曾尝试改成「长度 + 轻量哈希」，实测在 1200 个 key 下比 join 慢 2.8 倍
 * （见 docs/plugin-optimization.md 的 P2-8 评估），故保留 join。
 * 这里只固化「缓存不会串用」这一语义，不约束 key 的具体构造方式。
 */
describe('core/template-formatter - 正则缓存行为', () => {
  const buildRoutes = (
    entries: Array<[string, string]>
  ): Map<string, CachedRoute> =>
    new Map(
      entries.map(([key, componentName]) => [
        key,
        { path: key.slice('element('.length, -1), componentName }
      ])
    )

  const template = [
    'const routes = [',
    '  { element: "element(pages/Home.tsx)" },',
    '  { element: "element(pages/About.tsx)" }',
    ']'
  ].join('\n')

  it('同一 key 集合重复格式化结果一致（走缓存命中分支）', () => {
    const routes = buildRoutes([
      ['element(pages/Home.tsx)', 'Home'],
      ['element(pages/About.tsx)', 'About']
    ])

    const first = formatReactTemplate(template, routes, new Map(), false)
    const second = formatReactTemplate(template, routes, new Map(), false)

    expect(first).toBe(second)
    expect(first).toContain('<Home />')
    expect(first).toContain('<About />')
    expect(first).not.toContain('element(pages/')
  })

  it('不同 key 集合不会串用缓存的正则', () => {
    const first = formatReactTemplate(
      template,
      buildRoutes([
        ['element(pages/Home.tsx)', 'Home'],
        ['element(pages/About.tsx)', 'About']
      ]),
      new Map(),
      false
    )
    const second = formatReactTemplate(
      template,
      buildRoutes([['element(pages/Home.tsx)', 'Index']]),
      new Map(),
      false
    )

    expect(first).toContain('<About />')
    expect(second).toContain('<Index />')
    expect(second).not.toContain('<About />')
    // 未命中缓存的 key 保持原样
    expect(second).toContain('"element(pages/About.tsx)"')
  })

  it('缓存条数超过上限（50）后仍能得到正确结果（LRU 淘汰不影响语义）', () => {
    // 51 组不同的 key 集合，逼近并越过正则缓存上限
    for (let i = 0; i < 55; i++) {
      const key = `element(pages/Page${i}.tsx)`
      const out = formatReactTemplate(
        `{ element: "${key}" }`,
        buildRoutes([[key, `C${i}`]]),
        new Map(),
        false
      )
      expect(out).toBe(`{ element: <C${i} /> }`)
    }
  })
})
