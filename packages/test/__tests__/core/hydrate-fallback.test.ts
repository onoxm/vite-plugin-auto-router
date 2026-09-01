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
import {
  DEFAULT_CONFIG_PATTERN,
  invalidateFileCache
} from '../../../plugin/src/utils'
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

  it('使用 .config.tsx 扩展名生成 hydrateFallbackElement（触发 router lazy 模式）', async () => {
    setupProject('tsx')
    const routesPath = path.join(tmpDir, 'src/router/autoRouter.tsx')
    let content = ''

    await generateRoutes({
      routesPath,
      lazy: false,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: reactAdapter,
      configPattern: DEFAULT_CONFIG_PATTERN,
      resolvedPagesDir: path.join(tmpDir, 'src/pages'),
      projectRoot: tmpDir,
      onCodeGenerated: code => {
        content = code
      }
    })

    // JSX 值正确输出到路由文件
    expect(content).toContain('hydrateFallbackElement: <Loading />')
    // hydrateFallbackElement 引用的组件 import 正确生成
    expect(content).toContain("import Loading from '../components/Loading'")
    // 配置了 hydrateFallbackElement → 使用 React Router lazy 属性
    expect(content).toContain(
      "lazy: () => import('../pages/index.tsx').then(m => ({ Component: m.default }))"
    )
    // 不应生成 element 字段（已被 lazy 替代）
    expect(content).not.toMatch(/element:\s*<Pages/)
    // 不应生成页面组件的同步 import（因为走 lazy 动态 import）
    expect(content).not.toMatch(/import\s+Pages\s+from/)
    // 不应生成 React.lazy 声明（因为不是全局 lazy 模式）
    expect(content).not.toMatch(/const\s+Pages\s*=\s*lazy/)
    // 不应引入 react 的 lazy/Suspense
    expect(content).not.toMatch(/import\s*\{[^}]*lazy/)
  })

  it('使用 .config.ts 扩展名生成 hydrateFallbackElement（兼容性）', async () => {
    setupProject('ts')
    const routesPath = path.join(tmpDir, 'src/router/autoRouter.tsx')
    let content = ''

    await generateRoutes({
      routesPath,
      lazy: false,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: reactAdapter,
      configPattern: DEFAULT_CONFIG_PATTERN,
      resolvedPagesDir: path.join(tmpDir, 'src/pages'),
      projectRoot: tmpDir,
      onCodeGenerated: code => {
        content = code
      }
    })
    expect(content).toContain('hydrateFallbackElement: <Loading />')
    expect(content).toContain("import Loading from '../components/Loading'")
    expect(content).toContain(
      "lazy: () => import('../pages/index.tsx').then(m => ({ Component: m.default }))"
    )
  })

  it('混合场景：hydratedRoute 走 router lazy，普通 route 走 React.lazy（全局 lazy:true）', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-hydrate-mix-'))
    fs.writeFileSync(path.join(tmpDir, 'tsconfig.json'), '{}')
    fs.mkdirSync(path.join(tmpDir, 'src/pages'), { recursive: true })
    fs.mkdirSync(path.join(tmpDir, 'src/components'), { recursive: true })

    // 两个页面：index 配置了 hydrateFallbackElement，about 没有
    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/index.tsx'),
      `export default function Home() { return null }\n`
    )
    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/about.tsx'),
      `export default function About() { return null }\n`
    )
    fs.writeFileSync(
      path.join(tmpDir, 'src/components/Loading.tsx'),
      `export default function Loading() { return null }\n`
    )
    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/index.config.tsx'),
      `import Loading from '../components/Loading'\n\nexport default {\n  hydrateFallbackElement: <Loading />\n}\n`
    )
    // about 没有配置文件 → 全局 lazy:true 控制 → React.lazy

    const routesPath = path.join(tmpDir, 'src/router/autoRouter.tsx')
    let content = ''

    await generateRoutes({
      routesPath,
      lazy: true,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: reactAdapter,
      configPattern: DEFAULT_CONFIG_PATTERN,
      resolvedPagesDir: path.join(tmpDir, 'src/pages'),
      projectRoot: tmpDir,
      onCodeGenerated: code => {
        content = code
      }
    })

    // index 路由：router lazy 模式（lazy 属性 + hydrateFallbackElement）
    expect(content).toContain('hydrateFallbackElement: <Loading />')
    expect(content).toContain(
      "lazy: () => import('../pages/index.tsx').then(m => ({ Component: m.default }))"
    )
    // index 不走 React.lazy（组件名可能是 Pages 或 Home）
    expect(content).not.toMatch(/const\s+(Pages|Home)\s*=\s*lazy/)

    // about 路由：React.lazy 模式（Suspense 包裹）
    expect(content).toMatch(/const\s+PagesAbout\s*=\s*lazy\(/)
    expect(content).toMatch(/<Suspense><PagesAbout\s*\/><\/Suspense>/)

    // 全局 react import 存在（因为 about 需要 lazy/Suspense）
    expect(content).toMatch(
      /import\s*\{\s*lazy,\s*Suspense\s*\}\s*from\s*'react'/
    )

    // index 页面组件不应被同步 import
    expect(content).not.toMatch(/import\s+Home\s+from/)
  })

  it('全局 lazy:true 且所有路由都配置了 hydrateFallbackElement → 不引入 react lazy/Suspense', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-hydrate-all-'))
    fs.writeFileSync(path.join(tmpDir, 'tsconfig.json'), '{}')
    fs.mkdirSync(path.join(tmpDir, 'src/pages'), { recursive: true })
    fs.mkdirSync(path.join(tmpDir, 'src/components'), { recursive: true })

    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/index.tsx'),
      `export default function Home() { return null }\n`
    )
    fs.writeFileSync(
      path.join(tmpDir, 'src/components/Loading.tsx'),
      `export default function Loading() { return null }\n`
    )
    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/index.config.tsx'),
      `import Loading from '../components/Loading'\n\nexport default {\n  hydrateFallbackElement: <Loading />\n}\n`
    )

    const routesPath = path.join(tmpDir, 'src/router/autoRouter.tsx')
    let content = ''

    await generateRoutes({
      routesPath,
      lazy: true,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: reactAdapter,
      configPattern: DEFAULT_CONFIG_PATTERN,
      resolvedPagesDir: path.join(tmpDir, 'src/pages'),
      projectRoot: tmpDir,
      onCodeGenerated: code => {
        content = code
      }
    })

    // 所有路由都是 router lazy → 不需要 react 的 lazy/Suspense
    expect(content).not.toMatch(/from\s*'react'/)
    expect(content).toContain(
      "lazy: () => import('../pages/index.tsx').then(m => ({ Component: m.default }))"
    )
  })

  it('HydrateFallback（大写 H，组件类型）也触发 router lazy 模式', async () => {
    // React Router v7 中两个并行字段：
    //   hydrateFallbackElement: React.ReactNode（接收 JSX 元素 <Loading />）
    //   HydrateFallback: React.ComponentType（接收组件引用 Loading）
    // 两者都应触发 router lazy 模式
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-hydrate-case-'))
    fs.writeFileSync(path.join(tmpDir, 'tsconfig.json'), '{}')
    fs.mkdirSync(path.join(tmpDir, 'src/pages'), { recursive: true })
    fs.mkdirSync(path.join(tmpDir, 'src/components'), { recursive: true })

    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/index.tsx'),
      `export default function Home() { return null }\n`
    )
    fs.writeFileSync(
      path.join(tmpDir, 'src/components/Loading.tsx'),
      `export default function Loading() { return null }\n`
    )
    // HydrateFallback 接收组件引用（不是 JSX 元素）
    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/index.config.tsx'),
      `import Loading from '../components/Loading'\n\nexport default {\n  HydrateFallback: Loading\n}\n`
    )

    const routesPath = path.join(tmpDir, 'src/router/autoRouter.tsx')
    let content = ''

    await generateRoutes({
      routesPath,
      lazy: false,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: reactAdapter,
      configPattern: DEFAULT_CONFIG_PATTERN,
      resolvedPagesDir: path.join(tmpDir, 'src/pages'),
      projectRoot: tmpDir,
      onCodeGenerated: code => {
        content = code
      }
    })

    // 大写 HydrateFallback 也应触发 router lazy 模式
    expect(content).toContain('HydrateFallback: Loading')
    expect(content).toContain(
      "lazy: () => import('../pages/index.tsx').then(m => ({ Component: m.default }))"
    )
    // 不应生成 element 字段
    expect(content).not.toMatch(/element:\s*<Pages/)
  })

  it('增量重建：移除 hydrateFallbackElement 后恢复同步 import（lazyMode 残留回归）', async () => {
    setupProject('tsx')
    const configPath = path.join(tmpDir, 'src/pages/index.config.tsx')
    const routesPath = path.join(tmpDir, 'src/router/autoRouter.tsx')
    let content = ''

    const runGenerate = (incremental = false) =>
      generateRoutes({
        routesPath,
        lazy: false,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: DEFAULT_CONFIG_PATTERN,
        resolvedPagesDir: path.join(tmpDir, 'src/pages'),
        projectRoot: tmpDir,
        incremental,
        changedFiles: incremental ? [configPath] : undefined,
        onCodeGenerated: code => {
          content = code
        }
      })

    // 第一次生成：配置 hydrateFallbackElement → router lazy 模式，无同步 import
    await runGenerate()
    expect(content).toContain(
      "lazy: () => import('../pages/index.tsx').then(m => ({ Component: m.default }))"
    )
    expect(content).not.toMatch(/import\s+Pages\s+from/)

    // 模拟 HMR：仅该配置文件变更，移除 hydrateFallbackElement
    fs.writeFileSync(configPath, `export default { type: 'single' }\n`)
    // 显式推进 mtime，确保增量扫描判定为已变更
    const later = new Date(Date.now() + 10_000)
    fs.utimesSync(configPath, later, later)
    // 与 HMR 控制器行为一致：变更文件先失效内容缓存再增量重建
    invalidateFileCache(configPath)

    await runGenerate(true)

    // lazyMode 不应残留：恢复 element 与同步 import
    expect(content).toMatch(/element:\s*<Pages\s*\/>/)
    expect(content).toMatch(/import\s+Pages\s+from/)
    expect(content).not.toContain("lazy: () => import('../pages/index.tsx')")
  })
})
