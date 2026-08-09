/**
 * hydrateFallbackElement / JSX 配置值支持测试
 * @description 验证配置文件中的 React 元素值（如 hydrateFallbackElement: <Loading />）
 *              能被正确解析并输出到生成的路由文件中。
 *              同时验证 .config.tsx 扩展名支持。
 */

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import { generateRoutes } from '../../../plugin/src/core/generator'
import { reactAdapter } from '../../../plugin/src/core/framework-adapters'
import { DEFAULT_CONFIG_PATTERN } from '../../../plugin/src/utils'
import { parseConfigContent } from '../../../plugin/src/parser'

function isCodeFragment(v: unknown): v is { __code: true; source: string } {
  return (
    typeof v === 'object' &&
    v !== null &&
    (v as { __code?: unknown }).__code === true
  )
}

describe('JSX 配置值解析 - parser 层', () => {
  it('解析自闭合 JSX 元素 <Loading />', () => {
    const src = `export default { hydrateFallbackElement: <Loading /> }`
    const result = parseConfigContent(src)
    expect(result).not.toBeNull()
    const value = result!.value
    expect(isCodeFragment(value.hydrateFallbackElement)).toBe(true)
    expect((value.hydrateFallbackElement as { source: string }).source).toBe(
      '<Loading />'
    )
  })

  it('解析带属性的 JSX 元素', () => {
    const src = `export default { errorElement: <ErrorBoundary fallback="oops" /> }`
    const result = parseConfigContent(src)
    expect(result).not.toBeNull()
    const value = result!.value
    expect(isCodeFragment(value.errorElement)).toBe(true)
    expect((value.errorElement as { source: string }).source).toContain(
      '<ErrorBoundary fallback="oops" />'
    )
  })

  it('解析带子元素的 JSX <Layout><Child /></Layout>', () => {
    const src = `export default { element: <Layout><Child /></Layout> }`
    const result = parseConfigContent(src)
    expect(result).not.toBeNull()
    const value = result!.value
    expect(isCodeFragment(value.element)).toBe(true)
    const source = (value.element as { source: string }).source
    expect(source).toContain('<Layout>')
    expect(source).toContain('<Child />')
    expect(source).toContain('</Layout>')
  })

  it('解析成员表达式标签 <UI.Loading />', () => {
    const src = `export default { hydrateFallbackElement: <UI.Loading /> }`
    const result = parseConfigContent(src)
    expect(result).not.toBeNull()
    const value = result!.value
    expect(isCodeFragment(value.hydrateFallbackElement)).toBe(true)
    expect((value.hydrateFallbackElement as { source: string }).source).toBe(
      '<UI.Loading />'
    )
  })

  it('解析表达式容器属性 <Comp prop={value} />', () => {
    const src = `export default { hydrateFallbackElement: <Comp count={1} /> }`
    const result = parseConfigContent(src)
    expect(result).not.toBeNull()
    const value = result!.value
    expect(isCodeFragment(value.hydrateFallbackElement)).toBe(true)
    expect(
      (value.hydrateFallbackElement as { source: string }).source
    ).toContain('count={1}')
  })

  it('JSX 与普通属性混合解析', () => {
    const src = `export default {
      type: 'single',
      hydrateFallbackElement: <Loading />,
      loader: () => ({ ok: true })
    }`
    const result = parseConfigContent(src)
    expect(result).not.toBeNull()
    const value = result!.value
    expect(value.type).toBe('single')
    expect(isCodeFragment(value.hydrateFallbackElement)).toBe(true)
    expect(isCodeFragment(value.loader)).toBe(true)
  })
})

describe('hydrateFallbackElement 端到端生成', () => {
  let tmpDir: string

  afterEach(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  function setupProject(configExt: 'tsx' | 'ts'): void {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-hydrate-'))

    fs.writeFileSync(path.join(tmpDir, 'tsconfig.json'), '{}')

    // 页面组件
    fs.mkdirSync(path.join(tmpDir, 'src/pages'), { recursive: true })
    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/index.tsx'),
      `export default function Home() { return null }\n`
    )

    // 被引用的组件
    fs.mkdirSync(path.join(tmpDir, 'src/components'), { recursive: true })
    fs.writeFileSync(
      path.join(tmpDir, 'src/components/Loading.tsx'),
      `export default function Loading() { return null }\n`
    )

    // 配置文件（支持 .config.tsx 与 .config.ts 两种扩展名）
    // 相对路径基于配置文件所在目录 src/pages/，Loading 在 src/components/，
    // 因此正确路径为 ../components/Loading（生成的路由文件位于 src/router/）
    fs.writeFileSync(
      path.join(tmpDir, `src/pages/index.config.${configExt}`),
      `import Loading from '../components/Loading'\n\nexport default {\n  hydrateFallbackElement: <Loading />\n}\n`
    )
  }

  it('使用 .config.tsx 扩展名生成 hydrateFallbackElement', async () => {
    setupProject('tsx')
    const routesPath = path.join(tmpDir, 'src/router/autoRouter.tsx')

    await generateRoutes({
      routesPath,
      lazy: false,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: reactAdapter,
      configPattern: DEFAULT_CONFIG_PATTERN,
      resolvedPagesDir: path.join(tmpDir, 'src/pages'),
      projectRoot: tmpDir
    })

    const content = fs.readFileSync(routesPath, 'utf-8')

    // JSX 值正确输出到路由文件
    expect(content).toContain('hydrateFallbackElement: <Loading />')
    // 组件 import 正确生成
    expect(content).toContain("import Loading from '../components/Loading'")
    // 主组件 element 正常生成（index.tsx 对应组件名为 Pages）
    expect(content).toMatch(/element: <Pages\b/)
  })

  it('使用 .config.ts 扩展名生成 hydrateFallbackElement（兼容性）', async () => {
    setupProject('ts')
    const routesPath = path.join(tmpDir, 'src/router/autoRouter.tsx')

    await generateRoutes({
      routesPath,
      lazy: false,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: reactAdapter,
      configPattern: DEFAULT_CONFIG_PATTERN,
      resolvedPagesDir: path.join(tmpDir, 'src/pages'),
      projectRoot: tmpDir
    })

    const content = fs.readFileSync(routesPath, 'utf-8')
    expect(content).toContain('hydrateFallbackElement: <Loading />')
    expect(content).toContain("import Loading from '../components/Loading'")
  })
})
