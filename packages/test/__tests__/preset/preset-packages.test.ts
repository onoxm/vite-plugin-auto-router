import { describe, expect, it } from 'vitest'
// 从 preset 源码直接导入：入口 `index` 已拆成 Node 安全层，`/react` 子路径会加载
// React 与虚拟模块，不该在 node 环境的单测里被连带求值
import { preset as reactPreset } from '../../../preset-react/src/preset'
import { preset as vuePreset } from '../../../preset-vue/src/preset'

/** 只构造 preset 实际读取的字段 */
const context = (
  meta: {
    paths: string[]
    patterns: Record<string, Record<string, string>>
    names: Record<string, string>
  },
  typesDir = 'src'
) =>
  ({
    framework: 'react',
    projectRoot: '/project',
    pagesDir: 'src/pages',
    typesDir,
    routesFile: 'virtual:onoxm-auto-router/react',
    routes: [],
    meta
  }) as never

const output = async (
  run: (context: never) => unknown,
  meta: Parameters<typeof context>[0],
  typesDir?: string
) => {
  const result = await run(context(meta, typesDir))
  expect(result).toBeDefined()
  return result as {
    files: { path: string; content: string }[]
    references?: string[]
  }
}

const META = {
  paths: ['/', '/about', '/order/[id]'],
  patterns: {
    '/': {},
    '/about': {},
    '/order/[id]': { id: 'string' }
  },
  names: {
    '/': '/',
    '/about': '/about',
    orderDetail: '/order/[id]'
  }
}

describe('@onoxm/auto-router-preset-react', () => {
  it('导出可直接传给 preset 配置项的函数', () => {
    expect(typeof reactPreset).toBe('function')
  })

  it('产出 RouteRegistry 模块增强', async () => {
    const { files, references } = await output(reactPreset, META)

    expect(files).toHaveLength(1)
    // 与 vite-env.d.ts 同目录，自动在 tsconfig include 内
    expect(files[0].path).toBe('src/onoxm-auto-router.d.ts')
    // 不再需要注入 path 引用
    expect(references).toBeUndefined()

    const content = files[0].content
    // 生成件必须是模块（否则模块增强会退化为环境声明）
    expect(content).toContain('export {}')
    expect(content).toContain(
      "declare module '@onoxm/auto-router-preset-react'"
    )
    // 动态段用模板字面量，静态段用普通字符串
    expect(content).toContain('paths: "/" | "/about" | `/order/${string}`')
    // names 是名字本身，不做路径模板化
    expect(content).toContain('"/" | "/about" | "orderDetail"')
    expect(content).toContain('"/order/[id]": { "id": string }')
  })

  it('typesDir 为空串时落在项目根', async () => {
    const { files } = await output(reactPreset, META, '')

    expect(files[0].path).toBe('onoxm-auto-router.d.ts')
  })

  it('空元信息收敛为 never / 空对象', async () => {
    const { files } = await output(reactPreset, {
      paths: [],
      patterns: {},
      names: {}
    })

    expect(files[0].content).toContain('paths: never')
    expect(files[0].content).toContain('patterns: {}')
    expect(files[0].content).toContain('names: never')
  })
})

describe('@onoxm/auto-router-preset-vue', () => {
  it('导出可直接传给 preset 配置项的函数', () => {
    expect(typeof vuePreset).toBe('function')
  })

  it('产出 vue-router TypesConfig 模块增强', async () => {
    const { files, references } = await output(vuePreset, META)

    expect(files[0].path).toBe('src/onoxm-auto-router.d.ts')
    expect(references).toBeUndefined()

    const content = files[0].content
    expect(content).toContain(
      "import type { RouteRecordInfo } from 'vue-router'"
    )
    expect(content).toContain('export interface RouteNamedMap')
    // 对外语法 [id] 在生成给 vue-router 时转回 :id；paramsRaw 对齐 ParamValue<true>
    expect(content).toContain(
      '"orderDetail": RouteRecordInfo<"orderDetail", "/order/:id", { "id": string | number }, { "id": string }>'
    )
    // 无参数路由用 Record<never, never>
    expect(content).toContain(
      '"/": RouteRecordInfo<"/", "/", Record<never, never>, Record<never, never>>'
    )
    expect(content).toContain("declare module 'vue-router'")
    expect(content).toContain('interface TypesConfig')
    expect(content).toContain('RouteNamedMap: RouteNamedMap')
    expect(content).toContain('export {}')
  })

  it('产出 RouteRegistry 模块增强，供 /vue 的类型安全导航使用', async () => {
    const { files } = await output(vuePreset, META)

    const content = files[0].content
    expect(content).toContain("declare module '@onoxm/auto-router-preset-vue'")
    // 与 React 包同一套语法：动态段用模板字面量
    expect(content).toContain('paths: "/" | "/about" | `/order/${string}`')
    expect(content).toContain('"/order/[id]": { "id": string }')
    expect(content).toContain('"/" | "/about" | "orderDetail"')
  })

  it('typesDir 为空串时落在项目根', async () => {
    const { files } = await output(vuePreset, META, '')

    expect(files[0].path).toBe('onoxm-auto-router.d.ts')
  })
})
