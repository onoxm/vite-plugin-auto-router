import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactAdapter } from '../../../plugin/src/core/framework-adapters'
import { getRoutesCache } from '../../../plugin/src/core/routes-cache'
import {
  restoreComponentFromCache,
  restoreConfigFromCache,
  scanAllFiles,
  type CachedRoute,
  type PageConfigBase,
  type SharedScanContext
} from '../../../plugin/src/core/scanner'
import { invalidateFileCache } from '../../../plugin/src/utils'

// ============================================================================
// 测试工具
// ============================================================================

/** 统一用 / 作为分隔符，与 scanner 内部 normalizePathWithWindows 行为一致 */
const norm = (p: string): string => p.replace(/\\/g, '/')

function buildCtx(
  projectRoot: string,
  targetPath: string,
  overrides: Partial<SharedScanContext> = {}
): SharedScanContext {
  return {
    projectRoot,
    targetPath,
    isTs: true,
    configPattern: '**/*.config.ts',
    identifier: '.config.',
    componentKeyPrefix: 'element',
    normalizeIndexPath: reactAdapter.normalizeIndexPath,
    cachedRoutes: new Map<string, CachedRoute>(),
    componentNames: new Set<string>(),
    cachedFunctions: new Map<string, string>(),
    cachedConfigImports: new Map(),
    cachedTopLevelDefs: new Set<string>(),
    fileModTimes: new Map<string, number>(),
    cachedConfigs: new Map<string, PageConfigBase>(),
    ...overrides
  }
}

// ============================================================================
// restoreComponentFromCache：缓存命中 / 未命中分支
// ============================================================================

describe('core/scanner - restoreComponentFromCache', () => {
  const projectRoot = '/fake/project'
  const targetPath = path.join(projectRoot, 'src/router.ts')

  it('缓存命中时写入 pagesComponent', () => {
    // getRelativePath 取 targetPath 的 dirname（/fake/project/src），
    // 相对它得到 'pages/about.tsx'
    const filePath = '/fake/project/src/pages/about.tsx'
    const relativeTargetPath = 'pages/about.tsx'
    const key = `element(${relativeTargetPath})`
    const ctx = buildCtx(projectRoot, targetPath, {
      cachedRoutes: new Map([
        [key, { path: relativeTargetPath, componentName: 'About' }]
      ])
    })
    const pagesComponent: Record<string, string> = {}

    restoreComponentFromCache(ctx, filePath, pagesComponent)

    // normalizeIndexPath 不会去除扩展名（仅处理 index.tsx→index.ts）
    expect(pagesComponent['/src/pages/about.tsx']).toBe(key)
  })

  it('缓存未命中时 pagesComponent 不被修改', () => {
    const filePath = '/fake/project/src/pages/missing.tsx'
    const ctx = buildCtx(projectRoot, targetPath, {
      cachedRoutes: new Map()
    })
    const pagesComponent: Record<string, string> = {}

    restoreComponentFromCache(ctx, filePath, pagesComponent)

    expect(Object.keys(pagesComponent)).toHaveLength(0)
  })

  it('index.tsx 文件路径被 normalizeIndexPath 正确规范化', () => {
    const filePath = '/fake/project/src/pages/index.tsx'
    const relativeTargetPath = 'pages/index.tsx'
    const key = `element(${relativeTargetPath})`
    const ctx = buildCtx(projectRoot, targetPath, {
      cachedRoutes: new Map([
        [key, { path: relativeTargetPath, componentName: 'Pages' }]
      ])
    })
    const pagesComponent: Record<string, string> = {}

    restoreComponentFromCache(ctx, filePath, pagesComponent)

    // normalizeIndexPath: index.tsx → index.ts
    expect(pagesComponent['/src/pages/index.ts']).toBe(key)
  })
})

// ============================================================================
// restoreConfigFromCache：缓存命中 / 未命中分支
// ============================================================================

describe('core/scanner - restoreConfigFromCache', () => {
  const projectRoot = '/fake/project'
  const targetPath = path.join(projectRoot, 'src/router.ts')

  it('缓存命中时写入 pagesConfig', () => {
    const filePath = '/fake/project/src/pages/about.config.ts'
    const relativeProjectPath = 'src/pages/about.config.ts'
    const cachedConfig: PageConfigBase = { type: 'single' }
    const ctx = buildCtx(projectRoot, targetPath, {
      cachedConfigs: new Map([[relativeProjectPath, cachedConfig]])
    })
    const pagesConfig: Record<string, PageConfigBase> = {}

    restoreConfigFromCache(ctx, filePath, pagesConfig)

    expect(pagesConfig[`/${relativeProjectPath}`]).toBe(cachedConfig)
  })

  it('缓存未命中时 pagesConfig 不被修改', () => {
    const filePath = '/fake/project/src/pages/missing.config.ts'
    const ctx = buildCtx(projectRoot, targetPath, {
      cachedConfigs: new Map()
    })
    const pagesConfig: Record<string, PageConfigBase> = {}

    restoreConfigFromCache(ctx, filePath, pagesConfig)

    expect(Object.keys(pagesConfig)).toHaveLength(0)
  })
})

// ============================================================================
// scanAllFiles：增量模式 / 缓存命中 / 缓存失效集成测试
// 使用真实临时目录，避免 mock 内部模块结构
// ============================================================================

describe('core/scanner - scanAllFiles 增量缓存逻辑', () => {
  let tmpDir: string
  let pagesDir: string
  let routesPath: string
  let ctx: SharedScanContext

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-scanner-test-'))
    pagesDir = path.join(tmpDir, 'src/pages')
    routesPath = path.join(tmpDir, 'src/router.ts')
    fs.mkdirSync(pagesDir, { recursive: true })
    ctx = buildCtx(tmpDir, routesPath)
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  const componentPattern = '**/*.{tsx,jsx}'
  const configPattern = '**/*.config.ts'

  it('首次全量扫描应扫描并缓存组件文件', async () => {
    const componentFile = path.join(pagesDir, 'about.tsx')
    fs.writeFileSync(componentFile, 'export default function About() {}')

    const result = await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )

    // key = `element(pages/about.tsx)`，pagesComponent 路径含扩展名
    expect(result.pagesComponent['/src/pages/about.tsx']).toMatch(
      /^element\(.*about\.tsx\)$/
    )
    // fileModTimes 的 key 是 normalize 后的路径
    expect(ctx.fileModTimes.has(norm(componentFile))).toBe(true)
    // 组件名基于 'pages/about.tsx' 生成 → PagesAbout
    expect(ctx.componentNames.has('PagesAbout')).toBe(true)
  })

  it('增量模式下未变更文件应直接复用缓存（跳过 stat）', async () => {
    const componentFile = path.join(pagesDir, 'about.tsx')
    fs.writeFileSync(componentFile, 'export default function About() {}')

    // 第一次全量扫描，填充缓存
    const firstResult = await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )
    const firstKey = firstResult.pagesComponent['/src/pages/about.tsx']
    expect(firstKey).toBeTruthy()

    // 切换到增量模式：changedFiles 为空，所有文件应跳过 stat 直接复用缓存
    ctx.incremental = true
    ctx.changedFiles = new Set()
    const normalizedFile = norm(componentFile)
    const originalMtime = ctx.fileModTimes.get(normalizedFile)!
    // 篡改 mtime 为一个旧值，若增量逻辑真的跳过 stat，应不影响结果
    ctx.fileModTimes.set(normalizedFile, originalMtime - 100000)

    const secondResult = await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )

    // 应复用同一缓存 key
    expect(secondResult.pagesComponent['/src/pages/about.tsx']).toBe(firstKey)
    // mtime 不应被刷新（因为跳过了 stat）
    expect(ctx.fileModTimes.get(normalizedFile)).toBe(originalMtime - 100000)
  })

  it('增量模式下变更文件应重新 stat 并更新缓存', async () => {
    const componentFile = path.join(pagesDir, 'about.tsx')
    fs.writeFileSync(componentFile, 'export default function About() {}')

    // 第一次全量扫描
    await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )
    const normalizedFile = norm(componentFile)
    const originalMtime = ctx.fileModTimes.get(normalizedFile)!

    // 等待 mtime 精度，确保新写入的 mtime 不同
    await new Promise(resolve => setTimeout(resolve, 50))
    fs.writeFileSync(componentFile, 'export default function Updated() {}')

    // 增量模式：标记为变更文件
    ctx.incremental = true
    ctx.changedFiles = new Set([normalizedFile])

    const result = await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )

    // 应重新扫描，mtime 应更新
    expect(ctx.fileModTimes.get(normalizedFile)).toBeGreaterThan(originalMtime)
    // 组件应仍存在
    expect(result.pagesComponent['/src/pages/about.tsx']).toBeTruthy()
  })

  it('增量模式下文件被删除应从 fileModTimes 中清理（缓存失效）', async () => {
    const componentFile = path.join(pagesDir, 'about.tsx')
    fs.writeFileSync(componentFile, 'export default function About() {}')

    // 第一次全量扫描
    await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )
    const normalizedFile = norm(componentFile)
    expect(ctx.fileModTimes.has(normalizedFile)).toBe(true)

    // 删除文件
    fs.unlinkSync(componentFile)

    // 增量模式：changedFiles 包含已删除文件（模拟 unlink 事件）
    ctx.incremental = true
    ctx.changedFiles = new Set([normalizedFile])

    await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )

    // 已删除文件的 mtime 应被清理
    expect(ctx.fileModTimes.has(normalizedFile)).toBe(false)
  })

  it('配置文件缓存命中时应直接复用缓存', async () => {
    const componentFile = path.join(pagesDir, 'about.tsx')
    const configFile = path.join(pagesDir, 'about.config.ts')
    fs.writeFileSync(componentFile, 'export default function About() {}')
    fs.writeFileSync(configFile, 'export default { type: "single" }')

    // 第一次全量扫描
    const firstResult = await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )
    expect(Object.keys(firstResult.pagesConfig)).toHaveLength(1)

    const cachedConfig = ctx.cachedConfigs.get('src/pages/about.config.ts')
    expect(cachedConfig).toBeTruthy()

    // 增量模式：配置文件未变更，应复用缓存
    ctx.incremental = true
    ctx.changedFiles = new Set()

    const secondResult = await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )

    // 应从缓存恢复同一配置（对象身份相同）
    expect(secondResult.pagesConfig['/src/pages/about.config.ts']).toBe(
      cachedConfig
    )
  })

  it('配置文件变更时应重新解析并更新缓存', async () => {
    const componentFile = path.join(pagesDir, 'about.tsx')
    const configFile = path.join(pagesDir, 'about.config.ts')
    fs.writeFileSync(componentFile, 'export default function About() {}')
    fs.writeFileSync(configFile, 'export default { type: "single" }')

    // 第一次全量扫描
    await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )
    const originalConfig = ctx.cachedConfigs.get('src/pages/about.config.ts')
    expect(originalConfig).toBeTruthy()
    expect(originalConfig?.type).toBe('single')

    // 修改配置文件内容（等待 mtime 精度）
    await new Promise(resolve => setTimeout(resolve, 50))
    fs.writeFileSync(
      configFile,
      'export default { type: "wrap", path: "/custom" }'
    )

    // 增量模式：配置文件标记为变更
    ctx.incremental = true
    ctx.changedFiles = new Set([norm(configFile)])
    // 模拟 HMR 控制器：变更文件的内容缓存必须先失效，否则 readFileWithCache 返回旧内容
    invalidateFileCache(configFile)

    await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )

    // 配置应被重新解析（对象身份不同）
    const newConfig = ctx.cachedConfigs.get('src/pages/about.config.ts')
    expect(newConfig).not.toBe(originalConfig)
    expect(newConfig?.type).toBe('wrap')
  })

  it('配置文件变更时应清理旧的顶层定义缓存（clearConfigFileCache 间接验证）', async () => {
    const componentFile = path.join(pagesDir, 'about.tsx')
    const configFile = path.join(pagesDir, 'about.config.ts')
    fs.writeFileSync(componentFile, 'export default function About() {}')
    // 含顶层函数定义的配置文件
    fs.writeFileSync(
      configFile,
      'function myAction() { return 1 }\nexport default { action: myAction }'
    )

    // 第一次全量扫描
    await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )

    // 应有顶层定义被缓存（key 格式：${relativeProjectPath}-topLevel-${i}）
    const topLevelBefore = Array.from(ctx.cachedTopLevelDefs).filter(k =>
      k.startsWith('src/pages/about.config.ts-topLevel-')
    )
    expect(topLevelBefore.length).toBeGreaterThan(0)

    // 同样应缓存了对应的函数源码
    const funcsBefore = Array.from(ctx.cachedFunctions.keys()).filter(k =>
      k.startsWith('src/pages/about.config.ts-topLevel-')
    )
    expect(funcsBefore.length).toBeGreaterThan(0)

    // 修改配置文件：移除顶层函数定义（等待 mtime 精度）
    await new Promise(resolve => setTimeout(resolve, 50))
    fs.writeFileSync(configFile, 'export default { type: "single" }')

    // 增量模式：配置文件标记为变更
    ctx.incremental = true
    ctx.changedFiles = new Set([norm(configFile)])
    // 模拟 HMR 控制器：变更文件的内容缓存必须先失效，否则 readFileWithCache 返回旧内容
    invalidateFileCache(configFile)

    await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )

    // 旧的顶层定义应被清理（clearConfigFileCache 生效）
    const topLevelAfter = Array.from(ctx.cachedTopLevelDefs).filter(k =>
      k.startsWith('src/pages/about.config.ts-topLevel-')
    )
    expect(topLevelAfter).toHaveLength(0)

    const funcsAfter = Array.from(ctx.cachedFunctions.keys()).filter(k =>
      k.startsWith('src/pages/about.config.ts-topLevel-')
    )
    expect(funcsAfter).toHaveLength(0)
  })

  it('组件文件 mtime 未变化时应复用缓存（跳过重新生成组件名）', async () => {
    const componentFile = path.join(pagesDir, 'about.tsx')
    fs.writeFileSync(componentFile, 'export default function About() {}')

    // 第一次全量扫描
    await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )
    const originalName = 'PagesAbout'
    expect(ctx.componentNames.has(originalName)).toBe(true)

    // 增量模式：changedFiles 包含该文件，但 mtime 未变
    ctx.incremental = true
    ctx.changedFiles = new Set([norm(componentFile)])

    const result = await scanAllFiles(
      componentPattern,
      configPattern,
      pagesDir,
      undefined,
      false,
      ctx
    )

    // mtime 未变，应走 cachedMtime >= mtime 分支，复用缓存
    expect(result.pagesComponent['/src/pages/about.tsx']).toBeTruthy()
    // 组件名集合不应重复添加（仍是同一个）
    expect(ctx.componentNames.has(originalName)).toBe(true)
  })
})

// ============================================================================
// 布局文件名与独立配置文件：一次性弃用/移除提示
// ============================================================================

describe('core/scanner - 布局名与独立配置文件提示', () => {
  let tmpDir: string
  let pagesDir: string
  let ctx: SharedScanContext

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-layout-warn-'))
    pagesDir = path.join(tmpDir, 'src/pages')
    fs.mkdirSync(pagesDir, { recursive: true })
    ctx = buildCtx(tmpDir, path.join(tmpDir, 'src/router.ts'))
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
    vi.restoreAllMocks()
  })

  it('`__layout__` 触发弃用告警，`+layout` 不告警，且重复扫描不刷屏', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    fs.writeFileSync(
      path.join(pagesDir, '+layout.tsx'),
      'export default () => null'
    )
    fs.mkdirSync(path.join(pagesDir, 'about'))
    fs.writeFileSync(
      path.join(pagesDir, 'about/__layout__.tsx'),
      'export default () => null'
    )

    const scan = () =>
      scanAllFiles(
        '**/*.{tsx,jsx}',
        '**/*.config.ts',
        pagesDir,
        undefined,
        false,
        ctx
      )

    await scan()
    // 同一文件再次扫描（watch / HMR）不再重复提示
    await scan()

    const layoutWarnings = warnSpy.mock.calls
      .map(args => String(args[0]))
      .filter(message => message.includes('deprecated layout filename'))
    expect(layoutWarnings).toHaveLength(1)
    expect(layoutWarnings[0]).toContain('about/__layout__.tsx')
    // 告警要给出可直接采用的新文件名
    expect(layoutWarnings[0]).toContain('"+layout.tsx"')
    expect(layoutWarnings[0]).toContain('removed in 1.0')
    // 提示里要给出可执行的迁移入口
    expect(layoutWarnings[0]).toContain('migrateConfig')
  })

  it('布局配置文件 `__layout__.config.ts` 同样提示', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    fs.writeFileSync(
      path.join(pagesDir, '__layout__.config.ts'),
      'export default {}'
    )

    await scanAllFiles(
      '**/*.{tsx,jsx}',
      '**/*.config.ts',
      pagesDir,
      undefined,
      false,
      ctx
    )

    expect(
      warnSpy.mock.calls.some(args =>
        String(args[0]).includes('/__layout__.config.ts')
      )
    ).toBe(true)
    expect(
      warnSpy.mock.calls.some(args =>
        String(args[0]).includes('"+layout.config.ts"')
      )
    ).toBe(true)
  })

  it('`*.config.*` 每个文件只提示一次', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    fs.writeFileSync(
      path.join(pagesDir, 'about.tsx'),
      'export default () => null'
    )
    fs.writeFileSync(
      path.join(pagesDir, 'about.config.ts'),
      'export default {}'
    )

    const scan = () =>
      scanAllFiles(
        '**/*.{tsx,jsx}',
        '**/*.config.ts',
        pagesDir,
        undefined,
        false,
        ctx
      )
    await scan()
    // 同一文件再次扫描（watch / HMR）不再重复提示
    await scan()

    const messages = warnSpy.mock.calls
      .map(args => String(args[0]))
      .filter(message => message.includes('standalone page config file'))
    expect(messages).toHaveLength(1)
    expect(messages[0]).toContain('about.config.ts')
    expect(messages[0]).toContain('removed in 1.0')
  })
})

// ============================================================================
// SharedScanContext 类型契约
// ============================================================================

describe('core/scanner - SharedScanContext 类型契约', () => {
  it('应能构造完整的 SharedScanContext', () => {
    const ctx = buildCtx('/fake/project', '/fake/project/src/router.ts')
    expect(ctx.cachedRoutes).toBeInstanceOf(Map)
    expect(ctx.cachedConfigs).toBeInstanceOf(Map)
    expect(ctx.fileModTimes).toBeInstanceOf(Map)
    expect(ctx.componentNames).toBeInstanceOf(Set)
    expect(ctx.cachedTopLevelDefs).toBeInstanceOf(Set)
    expect(ctx.cachedConfigImports).toBeInstanceOf(Map)
  })

  it('缓存仓库应实例化全部告警去重集合', () => {
    const cache = getRoutesCache('/fake/cache-project')
    expect(cache.warnedLegacyLayoutFiles).toBeInstanceOf(Set)
    expect(cache.warnedStandaloneConfigFiles).toBeInstanceOf(Set)
  })
})
