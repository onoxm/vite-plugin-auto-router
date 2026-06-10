import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { reactAdapter, vueAdapter } from '../plugin/src/core/framework-config'
import { generateHMRRoutes } from '../plugin/src/core/hmr'

// ============================================================================
// 测试工具函数
// ============================================================================

let tempDir: string

const createTempDir = (): string => {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ono-auto-router-test-'))
}

const createTestFile = (filePath: string, content: string) => {
  const dir = path.dirname(filePath)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(filePath, content, 'utf-8')
}

const setupReactPages = (rootDir: string, isTs: boolean) => {
  const pagesDir = path.join(rootDir, 'src', 'pages')
  const ext = isTs ? 'tsx' : 'jsx'
  const configExt = isTs ? 'ts' : 'js'

  // 首页
  createTestFile(
    path.join(pagesDir, `index.${ext}`),
    `export default function Index() { return <div>Home</div> }`
  )

  // About 页面
  createTestFile(
    path.join(pagesDir, `about.${ext}`),
    `export default function About() { return <div>About</div> }`
  )

  // About 配置文件
  createTestFile(
    path.join(pagesDir, `about.config.${configExt}`),
    `export default { path: '/about-custom' }`
  )

  // 嵌套路由 - user 目录
  const userDir = path.join(pagesDir, 'user')
  createTestFile(
    path.join(userDir, `index.${ext}`),
    `export default function UserList() { return <div>User List</div> }`
  )
  createTestFile(
    path.join(userDir, `[id].${ext}`),
    `export default function UserDetail() { return <div>User Detail</div> }`
  )

  // 404 页面
  createTestFile(
    path.join(pagesDir, `404.${ext}`),
    `export default function NotFound() { return <div>404</div> }`
  )
}

const setupVuePages = (rootDir: string, isTs: boolean) => {
  const pagesDir = path.join(rootDir, 'src', 'views')
  const configExt = isTs ? 'ts' : 'js'

  // 首页
  createTestFile(
    path.join(pagesDir, 'index.vue'),
    `<template><div>Home</div></template>
<script>export default { name: 'Index' }</script>`
  )

  // About 页面
  createTestFile(
    path.join(pagesDir, 'about.vue'),
    `<template><div>About</div></template>
<script>export default { name: 'About' }</script>`
  )

  // About 配置文件
  createTestFile(
    path.join(pagesDir, `about.config.${configExt}`),
    `export default { path: '/about-custom' }`
  )

  // 嵌套路由 - user 目录
  const userDir = path.join(pagesDir, 'user')
  createTestFile(
    path.join(userDir, 'index.vue'),
    `<template><div>User List</div></template>
<script>export default { name: 'UserList' }</script>`
  )
  createTestFile(
    path.join(userDir, '[id].vue'),
    `<template><div>User Detail</div></template>
<script>export default { name: 'UserDetail' }</script>`
  )

  // 404 页面
  createTestFile(
    path.join(pagesDir, '404.vue'),
    `<template><div>404</div></template>
<script>export default { name: 'NotFound' }</script>`
  )
}

const setupHomePage = (
  rootDir: string,
  framework: 'react' | 'vue',
  isTs: boolean
) => {
  const pagesDir = path.join(
    rootDir,
    'src',
    framework === 'react' ? 'pages' : 'views'
  )
  const ext = framework === 'react' ? (isTs ? 'tsx' : 'jsx') : 'vue'
  createTestFile(
    path.join(pagesDir, `home.${ext}`),
    framework === 'react'
      ? `export default function Home() { return <div>Home</div> }`
      : `<template><div>Home</div></template>
<script>export default { name: 'Home' }</script>`
  )
}

const setupRootPage = (
  rootDir: string,
  framework: 'react' | 'vue',
  isTs: boolean
) => {
  const pagesDir = path.join(
    rootDir,
    'src',
    framework === 'react' ? 'pages' : 'views'
  )
  const ext = framework === 'react' ? (isTs ? 'tsx' : 'jsx') : 'vue'
  createTestFile(
    path.join(pagesDir, `__root__.${ext}`),
    framework === 'react'
      ? `export default function Root() { return <div>Root</div> }`
      : `<template><div>Root</div></template>
<script>export default { name: 'Root' }</script>`
  )
}

const getRoutesPath = (
  framework: 'react' | 'vue',
  rootDir: string,
  isTs: boolean
) => {
  const ext =
    framework === 'react' ? (isTs ? 'tsx' : 'jsx') : isTs ? 'ts' : 'js'
  return path.join(rootDir, 'src', 'router', `autoRouter.${ext}`)
}

const getRoutesDir = (routesPath: string) => {
  const parsed = path.parse(routesPath)
  return path.join(parsed.dir, parsed.name)
}

const getPagesDir = (framework: 'react' | 'vue') => {
  return framework === 'react' ? 'src/pages' : 'src/views'
}

// ============================================================================
// 生命周期
// ============================================================================

beforeEach(() => {
  tempDir = createTempDir()
})

afterEach(() => {
  try {
    fs.rmSync(tempDir, { recursive: true, force: true })
  } catch (error) {
    // 忽略清理错误
  }
})

// ============================================================================
// 测试用例
// ============================================================================

describe('core/hmr', () => {
  // ─── 基础导出测试 ───────────────────────────────────────────────
  describe('generateHMRRoutes function', () => {
    it('should export generateHMRRoutes function', () => {
      expect(typeof generateHMRRoutes).toBe('function')
    })
  })

  // ─── React + TS + Lazy 模式 ─────────────────────────────────────
  describe('React + TypeScript + Lazy mode', () => {
    it('should generate valid route files with lazy loading', () => {
      setupReactPages(tempDir, true)

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)

      // 验证目录和文件存在
      expect(fs.existsSync(routesDir)).toBe(true)
      expect(fs.existsSync(path.join(routesDir, 'index.ts'))).toBe(true)
      expect(fs.existsSync(path.join(routesDir, 'defineConfig.ts'))).toBe(true)
      expect(fs.existsSync(path.join(routesDir, 'autoRouter.tsx'))).toBe(true)

      // 验证 autoRouter.tsx 内容
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )
      expect(autoRouterContent).toContain(
        '// Auto-generated by ono-auto-router'
      )
      expect(autoRouterContent).toContain('import type { RouteObject }')
      expect(autoRouterContent).toContain('import.meta.glob')
      expect(autoRouterContent).toContain('Suspense')
      expect(autoRouterContent).toContain('lazy(')
      expect(autoRouterContent).toContain('export const routes')
    })

    it('should generate routes without lazy loading when lazy is false', () => {
      setupReactPages(tempDir, true)

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: false,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )

      // 非 lazy 模式不应包含 Suspense 和 lazy 调用
      expect(autoRouterContent).not.toContain('Suspense')
      expect(autoRouterContent).toContain('export const routes')
    })

    it('should include dynamic route parameter handling logic', () => {
      setupReactPages(tempDir, true)

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )

      // 验证包含方括号到冒号的转换逻辑
      expect(autoRouterContent).toContain('replaceBracketsWithColon')
      expect(autoRouterContent).toContain('replacePaths')
      // 验证包含路径处理核心函数
      expect(autoRouterContent).toContain('formatRoutes')
      expect(autoRouterContent).toContain('createBaseRoutes')
    })

    it('should include config file path replacement logic', () => {
      setupReactPages(tempDir, true)

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )

      // 验证配置文件路径替换逻辑
      expect(autoRouterContent).toContain('replacePath')
      expect(autoRouterContent).toContain('PATH_REPLACEMENTS')
      // 验证路径替换逻辑包含路径规范化
      expect(autoRouterContent).toContain('getRawPathFromConfig')
      expect(autoRouterContent).toContain('getCompPathFromConfig')
    })
  })

  // ─── React + JS 模式 ───────────────────────────────────────────
  describe('React + JavaScript mode', () => {
    it('should generate valid route files in JavaScript mode', () => {
      setupReactPages(tempDir, false)

      const routesPath = getRoutesPath('react', tempDir, false)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: false,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      // JS 模式应该直接生成单个文件，而不是目录
      expect(fs.existsSync(routesPath)).toBe(true)

      const autoRouterContent = fs.readFileSync(routesPath, 'utf-8')
      expect(autoRouterContent).toContain(
        '// Auto-generated by ono-auto-router'
      )
      expect(autoRouterContent).not.toContain('import type { RouteObject }')
      expect(autoRouterContent).toContain('import.meta.glob')
      expect(autoRouterContent).toContain('export const routes')
    })
  })

  // ─── Vue + TS 模式 ─────────────────────────────────────────────
  describe('Vue + TypeScript + Lazy mode', () => {
    it('should generate valid route files with lazy loading', () => {
      setupVuePages(tempDir, true)

      const routesPath = getRoutesPath('vue', tempDir, true)
      generateHMRRoutes({
        framework: 'vue',
        pagesDir: getPagesDir('vue'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: vueAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)

      expect(fs.existsSync(routesDir)).toBe(true)
      expect(fs.existsSync(path.join(routesDir, 'index.ts'))).toBe(true)
      expect(fs.existsSync(path.join(routesDir, 'defineConfig.ts'))).toBe(true)
      expect(fs.existsSync(path.join(routesDir, 'autoRouter.ts'))).toBe(true)

      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.ts'),
        'utf-8'
      )

      expect(autoRouterContent).toContain(
        '// Auto-generated by ono-auto-router'
      )
      expect(autoRouterContent).toContain('import type { RouteRecordRaw }')
      expect(autoRouterContent).toContain('import.meta.glob')
      expect(autoRouterContent).toContain('export const routes')
    })

    it('should handle dynamic route parameters like [id]', () => {
      setupVuePages(tempDir, true)

      const routesPath = getRoutesPath('vue', tempDir, true)
      generateHMRRoutes({
        framework: 'vue',
        pagesDir: getPagesDir('vue'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: vueAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.ts'),
        'utf-8'
      )

      // Vue 动态路由参数处理逻辑
      expect(autoRouterContent).toContain('replaceBracketsWithColon')
      expect(autoRouterContent).toContain('hasDuplicateProperty')
      expect(autoRouterContent).toContain('processRoutes')
    })
  })

  // ─── Vue + JS 模式 ─────────────────────────────────────────────
  describe('Vue + JavaScript mode', () => {
    it('should generate valid route files in JavaScript mode', () => {
      setupVuePages(tempDir, false)

      const routesPath = getRoutesPath('vue', tempDir, false)
      generateHMRRoutes({
        framework: 'vue',
        pagesDir: getPagesDir('vue'),
        routesPath,
        lazy: true,
        isTs: false,
        keepHome: false,
        keepRoot: false,
        config: vueAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      // JS 模式直接生成单个文件
      expect(fs.existsSync(routesPath)).toBe(true)

      const autoRouterContent = fs.readFileSync(routesPath, 'utf-8')
      expect(autoRouterContent).toContain(
        '// Auto-generated by ono-auto-router'
      )
      expect(autoRouterContent).not.toContain('import type { RouteRecordRaw }')
      expect(autoRouterContent).toContain('import.meta.glob')
      expect(autoRouterContent).toContain('export const routes')
    })
  })

  // ─── 边界条件测试 ───────────────────────────────────────────────
  describe('Edge cases - keepHome option', () => {
    it('should include /home path replacement in PATH_REPLACEMENTS when keepHome is false (React)', () => {
      setupReactPages(tempDir, true)
      setupHomePage(tempDir, 'react', true)

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )

      // 验证 PATH_REPLACEMENTS 中包含 '/home' 到 '/' 的映射
      expect(autoRouterContent).toContain('PATH_REPLACEMENTS')
      expect(autoRouterContent).toContain("'/home'")
      expect(autoRouterContent).toContain("'/'")
    })

    it('should NOT include /home path replacement when keepHome is true (React)', () => {
      setupReactPages(tempDir, true)
      setupHomePage(tempDir, 'react', true)

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: true,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )

      // keepHome=true 时，PATH_REPLACEMENTS 中不应该包含 '/home'
      const hasHomeReplacement = /'\/home'\s*:\s*'\/'/.test(autoRouterContent)
      expect(hasHomeReplacement).toBe(false)
    })

    it('should include /home path replacement logic when keepHome is false (Vue)', () => {
      setupVuePages(tempDir, true)
      setupHomePage(tempDir, 'vue', true)

      const routesPath = getRoutesPath('vue', tempDir, true)
      generateHMRRoutes({
        framework: 'vue',
        pagesDir: getPagesDir('vue'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: vueAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.ts'),
        'utf-8'
      )

      // Vue 模板使用 formatPath 函数来处理 home 路径
      expect(autoRouterContent).toContain('formatPath')
      expect(autoRouterContent).toContain("'/home'")
      expect(autoRouterContent).toContain("'/'")
    })
  })

  describe('Edge cases - keepRoot option', () => {
    it('should handle __root__ page correctly (React)', () => {
      setupReactPages(tempDir, true)
      setupRootPage(tempDir, 'react', true)

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )

      // __root__ 应该被识别为根路由包装器
      expect(autoRouterContent).toContain('/')
      expect(autoRouterContent).toContain('__root__')
    })

    it('should handle __root__ page correctly (Vue)', () => {
      setupVuePages(tempDir, true)
      setupRootPage(tempDir, 'vue', true)

      const routesPath = getRoutesPath('vue', tempDir, true)
      generateHMRRoutes({
        framework: 'vue',
        pagesDir: getPagesDir('vue'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: vueAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.ts'),
        'utf-8'
      )

      expect(autoRouterContent).toContain('/')
      expect(autoRouterContent).toContain('__root__')
    })
  })

  describe('Edge cases - 404 / notFound handling', () => {
    it('should generate 404 route as catch-all for React', () => {
      setupReactPages(tempDir, true)

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )

      // React 使用 /* 作为 catch-all 路由
      expect(autoRouterContent).toContain('/*')
    })

    it('should generate 404 route as catch-all for Vue', () => {
      setupVuePages(tempDir, true)

      const routesPath = getRoutesPath('vue', tempDir, true)
      generateHMRRoutes({
        framework: 'vue',
        pagesDir: getPagesDir('vue'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: vueAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.ts'),
        'utf-8'
      )

      // Vue 使用 /:pathMatch(.*)* 作为 catch-all
      expect(autoRouterContent).toContain(':pathMatch(.*)*')
    })
  })

  describe('Edge cases - custom config pattern', () => {
    it('should support custom config file pattern (.meta.ts)', () => {
      const pagesDir = path.join(tempDir, 'src', 'pages')

      createTestFile(
        path.join(pagesDir, 'index.tsx'),
        `export default function Index() { return <div>Home</div> }`
      )
      createTestFile(
        path.join(pagesDir, 'about.tsx'),
        `export default function About() { return <div>About</div> }`
      )
      // 使用 .meta.ts 格式
      createTestFile(
        path.join(pagesDir, 'about.meta.ts'),
        `export default { path: '/about-meta' }`
      )

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.meta.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )

      // 自定义 config pattern 中的标识符应该被正确识别
      expect(autoRouterContent).toContain('.meta.')
    })
  })

  describe('Framework specific differences', () => {
    it('should use element key for React components', () => {
      setupReactPages(tempDir, true)

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )

      expect(autoRouterContent).toContain('element')
    })

    it('should use component key for Vue components', () => {
      setupVuePages(tempDir, true)

      const routesPath = getRoutesPath('vue', tempDir, true)
      generateHMRRoutes({
        framework: 'vue',
        pagesDir: getPagesDir('vue'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: vueAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.ts'),
        'utf-8'
      )

      expect(autoRouterContent).toContain('component')
    })

    it('should use index: true for React index routes', () => {
      setupReactPages(tempDir, true)

      const routesPath = getRoutesPath('react', tempDir, true)
      generateHMRRoutes({
        framework: 'react',
        pagesDir: getPagesDir('react'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.tsx'),
        'utf-8'
      )

      // React 使用 index: true 表示索引路由
      expect(autoRouterContent).toContain('index')
    })

    it('should use path: "" for Vue index routes', () => {
      setupVuePages(tempDir, true)

      const routesPath = getRoutesPath('vue', tempDir, true)
      generateHMRRoutes({
        framework: 'vue',
        pagesDir: getPagesDir('vue'),
        routesPath,
        lazy: true,
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: vueAdapter,
        configPattern: '/**/*.config.{js,ts}'
      })

      const routesDir = getRoutesDir(routesPath)
      const autoRouterContent = fs.readFileSync(
        path.join(routesDir, 'autoRouter.ts'),
        'utf-8'
      )

      // Vue 使用 path: '' 表示索引路由
      expect(autoRouterContent).toContain("path: ''")
    })
  })
})
