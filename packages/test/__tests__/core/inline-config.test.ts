import { describe, expect, it } from 'vitest'
import {
  collectIdentifierRefs,
  extractInlineRouteConfig,
  resolveRouteConfigExportName
} from '../../../plugin/src/core/inline-config'

describe('resolveRouteConfigExportName', () => {
  it('关闭：undefined / false 返回 null', () => {
    expect(resolveRouteConfigExportName(undefined)).toBeNull()
    expect(resolveRouteConfigExportName(false)).toBeNull()
  })

  it('开启：true 使用默认名', () => {
    expect(resolveRouteConfigExportName(true)).toBe('routeConfig')
  })

  it('开启：字符串使用该名', () => {
    expect(resolveRouteConfigExportName('pageConfig')).toBe('pageConfig')
    expect(resolveRouteConfigExportName('$cfg')).toBe('$cfg')
  })

  it('非法名直接抛错', () => {
    for (const bad of [
      '',
      ' routeConfig',
      'routeConfig ',
      'a-b',
      '1abc',
      'default',
      'class',
      'await'
    ]) {
      expect(() => resolveRouteConfigExportName(bad)).toThrow(
        /Invalid "routeConfig" option/
      )
    }
  })
})

describe('collectIdentifierRefs', () => {
  it('跳过字符串 / 注释 / 正则，保留模板插值里的标识符', () => {
    const src = `
      const a = 'notA'
      // notComment
      /* notBlock */
      const re = /notRegex"/g
      const b = \`\${value} text\`
    `
    const refs = collectIdentifierRefs(src)
    expect(refs.has('a')).toBe(true)
    expect(refs.has('value')).toBe(true)
    expect(refs.has('notA')).toBe(false)
    expect(refs.has('notComment')).toBe(false)
    expect(refs.has('notBlock')).toBe(false)
  })
})

describe('extractInlineRouteConfig — 开启状态判定', () => {
  it('没有该导出 → absent', () => {
    expect(
      extractInlineRouteConfig('export default 1', 'routeConfig', false)
    ).toEqual({
      status: 'absent'
    })
  })

  it('同名但未导出 → absent', () => {
    const src = `const routeConfig = { path: '/x' }\nexport default function Page() { return null }`
    expect(extractInlineRouteConfig(src, 'routeConfig', false)).toEqual({
      status: 'absent'
    })
  })

  it('re-export 不跟随 → absent', () => {
    expect(
      extractInlineRouteConfig(
        `export { routeConfig } from './shared'`,
        'routeConfig',
        false
      )
    ).toEqual({ status: 'absent' })
  })

  it('先 import 再 export 不跟随 → absent', () => {
    const src = `
      import { routeConfig } from './shared'
      export { routeConfig }
    `
    expect(extractInlineRouteConfig(src, 'routeConfig', false)).toEqual({
      status: 'absent'
    })
  })

  it('本文件 const + export { } 形式 → ok', () => {
    const src = `
      const routeConfig = { path: '/local' }
      export { routeConfig }
      export default function Page() { return null }
    `
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.value).toMatchObject({ path: '/local' })
  })
})

describe('extractInlineRouteConfig — 形状', () => {
  const okCases: Array<[string, string]> = [
    ['对象字面量', `export const routeConfig = { path: '/a' }`],
    [
      'defineConfig',
      `import { defineConfig } from 'x'\nexport const routeConfig = defineConfig({ path: '/a' })`
    ],
    ['箭头返回对象', `export const routeConfig = () => ({ path: '/a' })`],
    [
      '函数体 return 对象',
      `export const routeConfig = function () { return { path: '/a' } }`
    ],
    [
      '类型标注 + satisfies',
      `type C = { path: string }\nexport const routeConfig = { path: '/a' } satisfies C`
    ],
    [
      '纯类型标注（不使用 defineConfig）',
      `type C = { path: string }\nexport const routeConfig: C = { path: '/a' }`
    ],
    [
      '泛型类型标注',
      `type C<T> = { path: T }\nexport const routeConfig: C<string> = { path: '/a' }`
    ],
    [
      '局部常量转存',
      `const meta = { path: '/a' }\nexport const routeConfig = meta`
    ]
  ]

  for (const [label, src] of okCases) {
    it(`${label} → ok`, () => {
      const result = extractInlineRouteConfig(src, 'routeConfig', false)
      expect(result.status).toBe('ok')
      if (result.status !== 'ok') return
      expect(result.value).toMatchObject({ path: '/a' })
    })
  }

  it('形状不符 → invalid', () => {
    expect(
      extractInlineRouteConfig(
        `export const routeConfig = 'nope'`,
        'routeConfig',
        false
      )
    ).toEqual({ status: 'invalid' })
  })

  it('导出为函数声明（无初始化器）→ invalid', () => {
    expect(
      extractInlineRouteConfig(
        `export function routeConfig() { return { path: '/a' } }`,
        'routeConfig',
        false
      )
    ).toEqual({ status: 'invalid' })
  })

  it('自定义名同规则生效', () => {
    const result = extractInlineRouteConfig(
      `export const pageConfig = { path: '/a' }`,
      'pageConfig',
      false
    )
    expect(result.status).toBe('ok')
  })
})

describe('extractInlineRouteConfig — 最小闭包', () => {
  it('只搬 routeConfig 引用到的定义与 import', () => {
    const src = `
import { helper } from './helper'
import { unused } from './unused'

const pageTitle = { text: 'About' }
const unusedLocal = 1

export const routeConfig = {
  title: pageTitle.text,
  loader: () => helper()
}

export default function Page() {
  return null
}
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    expect(result.topLevelDefs.map(d => d.name)).toEqual(['pageTitle'])
    expect(result.imports.map(i => i.name)).toEqual(['helper'])
  })

  it('传递引用会继续展开（含本文件类型定义）', () => {
    const src = `
type PageMeta = { title: string }
const raw = { title: 'X' }
const meta: PageMeta = { title: raw.title }

export const routeConfig = { title: meta.title }
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    expect(result.topLevelDefs.map(d => d.name)).toEqual([
      'PageMeta',
      'raw',
      'meta'
    ])
    expect(result.imports).toEqual([])
  })

  it('类型专用 import 不搬进生成文件（值空间不存在）', () => {
    const src = `
import type { RouteConfig } from 'virtual:onoxm-auto-router/react'

export const routeConfig: RouteConfig = { asIndex: true }
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    // `import type` 只是类型标注，不能被当成运行时 import 复制（虚拟模块路径还会被重写）
    expect(result.topLevelDefs).toEqual([])
    expect(result.imports).toEqual([])
  })

  it('routeConfig 自身不作为顶层定义搬运', () => {
    const src = `export const routeConfig = { path: '/a' }`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.topLevelDefs).toEqual([])
  })

  it('引用组件自身的自由标识符不会报错，也不会搬运', () => {
    const src = `
const componentOnly = 1
export const routeConfig = { path: '/a', loader: () => window.location.href }
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.topLevelDefs).toEqual([])
  })
})

describe('extractInlineRouteConfig — Vue SFC', () => {
  it('只从 <script> 里读，<template> / <style> 不参与', () => {
    const src = `<template>
  <div class="routeConfig">routeConfig</div>
</template>

<script setup lang="ts">
const title = 'Vue Page'
export const routeConfig = { path: '/vue-page', title: title }
</script>

<style>
.routeConfig { color: red; }
</style>
`
    const result = extractInlineRouteConfig(src, 'routeConfig', true)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.value).toMatchObject({ path: '/vue-page' })
    expect(result.topLevelDefs.map(d => d.name)).toEqual(['title'])
  })

  it('<template> 内的伪 <script> 文本不会被当成代码块', () => {
    const src = `<template>
  <pre><script>export const routeConfig = { path: '/wrong' }</script></pre>
</template>

<script>
export const routeConfig = { path: '/right' }
</script>
`
    const result = extractInlineRouteConfig(src, 'routeConfig', true)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.value).toMatchObject({ path: '/right' })
  })

  it('没有 script 块 → absent', () => {
    expect(
      extractInlineRouteConfig(
        '<template><div /></template>',
        'routeConfig',
        true
      )
    ).toEqual({ status: 'absent' })
  })

  it('script 里有导出但形状不符 → invalid', () => {
    expect(
      extractInlineRouteConfig(
        '<script>export const routeConfig = 1</script>',
        'routeConfig',
        true
      )
    ).toEqual({ status: 'invalid' })
  })
})
