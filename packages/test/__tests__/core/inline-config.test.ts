import { describe, expect, it } from 'vitest'
import {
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

  it('先 import 再 export（命名导入）也能识别', () => {
    const src = `
      import { routeConfig } from './shared'
      export { routeConfig }
    `
    expect(extractInlineRouteConfig(src, 'routeConfig', false)).toMatchObject({
      status: 'imported',
      binding: {
        name: 'routeConfig',
        source: './shared',
        kind: 'named',
        exported: 'routeConfig'
      }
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

describe('extractInlineRouteConfig — 严格 L2 引用', () => {
  it('只搬运配置值真正引用到的 import', () => {
    const src = `
import { helper } from './helper'
import { unused } from './unused'

export const routeConfig = {
  path: '/a',
  loader: () => helper()
}

export default function Page() {
  return null
}
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    expect(result.imports.map(i => i.name)).toEqual(['helper'])
  })

  it('引用本文件顶层 const → topLevelRef', () => {
    const src = `
const base = { path: '/base' }
export const routeConfig = base
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result).toEqual({ status: 'topLevelRef', names: ['base'] })
  })

  it('函数体内引用本文件顶层函数 → topLevelRef', () => {
    const src = `
const helper = () => 'x'
export const routeConfig = { loader: () => helper() }
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result).toEqual({ status: 'topLevelRef', names: ['helper'] })
  })

  it('多个顶层定义按出现顺序去重', () => {
    const src = `
const a = 1
const b = 2
export const routeConfig = { loader: () => a + b + a }
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result).toEqual({ status: 'topLevelRef', names: ['a', 'b'] })
  })

  it('对象键与顶层定义同名不算引用', () => {
    const src = `
const meta = { any: true }
export const routeConfig = { meta: 'static-title' }
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
  })

  it('参数 / 解构遮蔽不算引用', () => {
    const src = `
const params = 1
export const routeConfig = {
  loader: ({ params }: { params: { id: string } }) => params.id
}
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
  })

  it('函数体内局部声明遮蔽不算引用', () => {
    const src = `
const meta = 'top'
export const routeConfig = {
  loader: () => {
    const meta = 'local'
    return meta
  }
}
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
  })

  it('类型位置（as / satisfies / 参数类型 / 泛型实参）不算引用', () => {
    const src = `
import type { RouteConfig } from 'virtual:onoxm-auto-router/react'
import { Extra } from './types'
import { loadData } from './api'

type Result = { ok: boolean }

export const routeConfig: RouteConfig = {
  loader: (id: string) => loadData<Result>(id)
} satisfies Extra
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    // 类型专用 import 不搬；`Extra` 只在 satisfies 位置出现，也不搬
    expect(result.imports.map(i => i.name)).toEqual(['loadData'])
  })

  it('函数体内 import spread 会被搬运', () => {
    const src = `
import { base } from './detail.route'

export const routeConfig = {
  loader: () => {
    const merged = { ...base }
    return merged
  }
}
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.imports.map(i => i.name)).toEqual(['base'])
  })

  it('全局自由标识符不报错，也不搬运', () => {
    const src = `export const routeConfig = { loader: () => window.location.href }`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.imports).toEqual([])
  })

  it('routeConfig 自身不作为顶层定义', () => {
    const src = `export const routeConfig = { path: '/a' }`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.imports).toEqual([])
  })
})

describe('extractInlineRouteConfig — Vue SFC', () => {
  it('只从 <script> 里读，<template> / <style> 不参与', () => {
    const src = `<template>
  <div class="routeConfig">routeConfig</div>
</template>

<script setup lang="ts">
export const routeConfig = { path: '/vue-page', title: 'Vue Page' }
</script>

<style>
.routeConfig { color: red; }
</style>
`
    const result = extractInlineRouteConfig(src, 'routeConfig', true)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.value).toMatchObject({ path: '/vue-page' })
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

  it('script 里引用本文件顶层定义 → topLevelRef', () => {
    const src = `<script>
const title = 'Vue Page'
export const routeConfig = { path: '/x', title: title }
</script>
`
    expect(extractInlineRouteConfig(src, 'routeConfig', true)).toEqual({
      status: 'topLevelRef',
      names: ['title']
    })
  })
})

describe('extractInlineRouteConfig — transform 剥离区间', () => {
  /** 模拟 transform：从后往前删除，避免前一个区间让后面的偏移失效 */
  const applyStrip = (
    source: string,
    ranges: Array<{ start: number; end: number }>
  ): string => {
    let output = source
    for (const range of [...ranges].sort((a, b) => b.start - a.start)) {
      output = output.slice(0, range.start) + output.slice(range.end)
    }
    return output
  }

  it('export const：整条声明被删除，其它导出保留', () => {
    const src = `import { helper } from './helper'

export const routeConfig = {
  path: '/a',
  loader: () => helper()
}

export default function Page() {
  return null
}
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    const output = applyStrip(src, result.strip)
    expect(output).not.toContain('routeConfig')
    expect(output).toContain("from './helper'")
    expect(output).toContain('export default function Page()')
  })

  it('拆分写法：声明与 export { } 都被删除', () => {
    const src = `const routeConfig = { path: '/a' }

export { routeConfig }

export default function Page() {
  return null
}
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    const output = applyStrip(src, result.strip)
    expect(output).not.toContain('routeConfig')
    expect(output).toContain('export default function Page()')
  })

  it('多 specifier：只删除 routeConfig 与一个逗号', () => {
    const src = `const routeConfig = { path: '/a' }
const other = 1
export { routeConfig, other }
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    const output = applyStrip(src, result.strip)
    expect(output).not.toContain('routeConfig')
    expect(output).toContain('export { other }')
  })

  it('routeConfig 位于末尾：删除前面的逗号', () => {
    const src = `const routeConfig = { path: '/a' }
const other = 1
export { other, routeConfig }
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    const output = applyStrip(src, result.strip)
    expect(output).not.toContain('routeConfig')
    expect(output).toContain('export { other }')
  })

  it('Vue：区间换算到整个 SFC，标签结构保持不变', () => {
    const src = `<script lang="ts">
export const routeConfig = { path: '/a' }
</script>

<template>
  <div>page</div>
</template>
`
    const result = extractInlineRouteConfig(src, 'routeConfig', true)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    const output = applyStrip(src, result.strip)
    expect(output).not.toContain('routeConfig')
    expect(output).toContain('<script lang="ts">')
    expect(output).toContain('</script>')
    expect(output).toContain('<template>')
  })

  it('形状不符时不产出剥离区间', () => {
    const result = extractInlineRouteConfig(
      `export const routeConfig = 'nope'`,
      'routeConfig',
      false
    )
    expect(result.status).toBe('invalid')
  })
})

describe('extractInlineRouteConfig — 独立配置模块绑定', () => {
  it('export const routeConfig = cfg（default import）→ imported', () => {
    const src = `import cfg from './detail.route'

export const routeConfig = cfg
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result).toEqual({
      status: 'imported',
      binding: { name: 'cfg', source: './detail.route', kind: 'default' },
      strip: [{ start: expect.any(Number), end: expect.any(Number) }]
    })
  })

  it('import routeConfig + export { routeConfig } → imported', () => {
    const src = `import routeConfig from './detail.route'

export { routeConfig }
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('imported')
    if (result.status !== 'imported') return
    expect(result.binding).toEqual({
      name: 'routeConfig',
      source: './detail.route',
      kind: 'default'
    })
    // 整条 export 语句被剥离
    expect(result.strip).toHaveLength(1)
  })

  it('别名导出（export { cfg as routeConfig }）也能识别', () => {
    const src = `import cfg from './detail.route'

export { cfg as routeConfig }
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('imported')
    if (result.status !== 'imported') return
    expect(result.binding.name).toBe('cfg')
  })

  it('satisfies / as 断言不影响整份绑定识别', () => {
    const src = `import cfg from './detail.route'

export const routeConfig = cfg satisfies RouteConfig
`
    const result = extractInlineRouteConfig(src, 'routeConfig', false)
    expect(result.status).toBe('imported')
  })

  it('cfg.foo / cfg() 不是整份配置 → invalid', () => {
    for (const expr of ['cfg.foo', 'cfg()']) {
      const src = `import cfg from './detail.route'\nexport const routeConfig = ${expr}\n`
      expect(extractInlineRouteConfig(src, 'routeConfig', false)).toEqual({
        status: 'invalid'
      })
    }
  })

  it('纯 re-export 仍视为没有内联配置', () => {
    expect(
      extractInlineRouteConfig(
        `export { routeConfig } from './detail.route'`,
        'routeConfig',
        false
      )
    ).toEqual({ status: 'absent' })
  })

  it('type-only import 不能作为运行时配置 → invalid', () => {
    const src = `import type cfg from './detail.route'

export const routeConfig = cfg
`
    expect(extractInlineRouteConfig(src, 'routeConfig', false)).toEqual({
      status: 'invalid'
    })
  })
})
