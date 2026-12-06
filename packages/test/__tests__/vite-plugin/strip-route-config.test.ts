import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createVitePlugin } from '../../../plugin/src/vite-plugin/createPlugin'

/**
 * transform 剥离：从页面产物中删除 `routeConfig` 导出
 * @description 目标是「页面模块只剩默认导出的组件」：产物不残留配置，
 *              React Fast Refresh 不再因为命名导出退化为整页刷新。
 */
describe('transform 剥离 routeConfig', () => {
  let root: string

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-strip-'))
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  interface PluginHooks {
    configResolved: (this: unknown, config: unknown) => void
    transform: (
      this: unknown,
      code: string,
      id: string
    ) => { code: string; map: unknown } | undefined
  }

  const startPlugin = (
    framework: 'react' | 'vue',
    options?: Record<string, unknown>
  ): PluginHooks => {
    const plugin = createVitePlugin(framework)({
      routeConfig: true,
      ...options
    }) as unknown as PluginHooks
    plugin.configResolved.call({}, { root, command: 'serve' })
    return plugin
  }

  const pagePath = (name: string) => path.join(root, 'src', 'pages', name)

  it('React 页面：删除 routeConfig 导出，保留组件默认导出与其它 import', () => {
    const plugin = startPlugin('react')
    const src = `import { helper } from './helper'

export const routeConfig = {
  path: '/about',
  loader: () => helper()
}

export default function About() {
  return null
}
`
    const result = plugin.transform.call({}, src, pagePath('about.tsx'))
    expect(result).toBeDefined()
    expect(result!.code).not.toContain('routeConfig')
    expect(result!.code).toContain("from './helper'")
    expect(result!.code).toContain('export default function About')
  })

  it('多行配置：删除后保留换行，行号不整体偏移', () => {
    const plugin = startPlugin('react')
    const src = `import { helper } from './helper'

export const routeConfig = {
  path: '/about',
  loader: () => helper()
}

export default function About() {
  return null
}
`
    const result = plugin.transform.call({}, src, pagePath('about.tsx'))
    expect(result).toBeDefined()
    expect(result!.code.split('\n')).toHaveLength(src.split('\n').length)
  })

  it('独立配置模块：删除页面的导出，保留 import 绑定', () => {
    const plugin = startPlugin('react')
    const direct = `import cfg from './detail.route'

export const routeConfig = cfg

export default function Detail() {
  return null
}
`
    const directResult = plugin.transform.call(
      {},
      direct,
      pagePath('detail.tsx')
    )
    expect(directResult).toBeDefined()
    expect(directResult!.code).not.toContain('routeConfig')
    expect(directResult!.code).toContain("import cfg from './detail.route'")
    expect(directResult!.code).toContain('export default function Detail')

    const split = `import routeConfig from './detail.route'

export { routeConfig }

export default function Detail() {
  return null
}
`
    const splitResult = plugin.transform.call({}, split, pagePath('detail.tsx'))
    expect(splitResult).toBeDefined()
    expect(splitResult!.code).not.toContain('export { routeConfig }')
    expect(splitResult!.code).toContain(
      "import routeConfig from './detail.route'"
    )
    expect(splitResult!.code).toContain('export default function Detail')
  })

  it('关闭时不处理任何模块', () => {
    const plugin = createVitePlugin('react')({}) as unknown as PluginHooks
    plugin.configResolved.call({}, { root, command: 'serve' })

    expect(
      plugin.transform.call(
        {},
        `export const routeConfig = { path: '/a' }\nexport default function X() { return null }`,
        pagePath('about.tsx')
      )
    ).toBeUndefined()
  })

  it('非页面目录 / 非组件扩展名 / 带 query 的子模块都不处理', () => {
    const plugin = startPlugin('react')
    const src = `export const routeConfig = { path: '/a' }\nexport default function X() { return null }`

    expect(
      plugin.transform.call(
        {},
        src,
        path.join(root, 'src', 'components', 'x.tsx')
      )
    ).toBeUndefined()
    expect(plugin.transform.call({}, src, pagePath('about.ts'))).toBeUndefined()
    expect(
      plugin.transform.call({}, src, pagePath('about.tsx') + '?used')
    ).toBeUndefined()
  })

  it('形状不符时不剥离（避免误删同名普通导出）', () => {
    const plugin = startPlugin('react')
    const src = `export const routeConfig = 'nope'\nexport default function X() { return null }`

    expect(
      plugin.transform.call({}, src, pagePath('about.tsx'))
    ).toBeUndefined()
  })

  it('Vue SFC：删除只剩类型 import 的普通 script 块，避免缺少 default 导出', () => {
    const plugin = startPlugin('vue')
    const src = `<script lang="ts">
import type { RouteConfig } from 'virtual:onoxm-auto-router/vue'

export const routeConfig: RouteConfig = { path: '/about' }
</script>

<script setup lang="ts">
const title = 'About'
</script>

<template><div>{{ title }}</div></template>
`
    const result = plugin.transform.call({}, src, pagePath('about.vue'))
    expect(result).toBeDefined()
    expect(result!.code).not.toContain('routeConfig')
    expect(result!.code).not.toContain('<script lang="ts">')
    expect(result!.code).toContain('<script setup lang="ts">')
    expect(result!.code).toContain(
      '<template><div>{{ title }}</div></template>'
    )
  })

  it('Vue SFC：普通 script 还有运行时内容时保留块', () => {
    const plugin = startPlugin('vue')
    const src = `<script lang="ts">
import { helper } from './helper'

export const routeConfig = { path: '/about' }
console.log(helper)
</script>

<script setup lang="ts">
const title = 'About'
</script>

<template><div>{{ title }}</div></template>
`
    const result = plugin.transform.call({}, src, pagePath('about.vue'))
    expect(result).toBeDefined()
    expect(result!.code).not.toContain('routeConfig')
    expect(result!.code).toContain('<script lang="ts">')
    expect(result!.code).toContain('console.log(helper)')
  })
})
