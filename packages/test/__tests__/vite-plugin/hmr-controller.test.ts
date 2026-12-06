import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GenerateRoutesTemplateParams } from '../../../plugin/src/core/generate-routes-file'
import { HMR_DEBOUNCE_MS } from '../../../plugin/src/utils/constants'
import { createHmrController } from '../../../plugin/src/vite-plugin/hmr-controller'

/**
 * 防抖间隔在这里**写死**为 100ms，而不是 import 常量再比较。
 * 原因：这个文件曾经在测试内复刻过一份实现，副本里的防抖值写成 200ms 而真身是 100ms，
 * 于是「改了常量用例照样绿」。写死 + 下一条断言把常量与这里的值钉在一起，
 * 常量一旦变动就会把本文件打红，提示同步核对。
 */
const DEBOUNCE_MS = 100

const PROJECT_ROOT = '/project'
const PAGES_DIR = './src/views'
const CONFIG_PATTERN = '/**/*.config.{js,ts,jsx,tsx}'

const resolvedPagesDir = path.resolve(PROJECT_ROOT, PAGES_DIR)

/** pages 目录内的绝对路径（与控制器内部同样的路径解析，跨平台一致） */
const inside = (...segments: string[]): string =>
  path.join(resolvedPagesDir, ...segments)

/** 与 pages 目录同级的兄弟目录：目录名以 pagesDir 的名字为前缀 */
const sibling = (dirName: string, ...segments: string[]): string =>
  path.join(path.dirname(resolvedPagesDir), dirName, ...segments)

interface Harness {
  controller: ReturnType<typeof createHmrController>
  generate: ReturnType<typeof vi.fn>
  invalidateCache: ReturnType<typeof vi.fn>
}

function createHarness(
  options: {
    framework?: 'react' | 'vue'
    hasParams?: boolean
    resolved?: boolean
    isRouteConfigModule?: (filePath: string) => boolean
  } = {}
): Harness {
  const {
    framework = 'vue',
    hasParams = true,
    resolved = true,
    isRouteConfigModule
  } = options

  const params: GenerateRoutesTemplateParams = {
    framework,
    pagesDir: PAGES_DIR,
    projectRoot: PROJECT_ROOT,
    lazy: false,
    configPattern: CONFIG_PATTERN
  }

  const generate = vi.fn<(p: GenerateRoutesTemplateParams) => Promise<void>>(
    async () => {}
  )
  const invalidateCache = vi.fn<(file: string) => void>()

  const controller = createHmrController({
    framework,
    pagesDir: PAGES_DIR,
    configPattern: CONFIG_PATTERN,
    getResolvedParams: () => (hasParams ? params : null),
    generate,
    invalidateCache,
    isRouteConfigModule
  })

  if (resolved) controller.resolvePaths(PROJECT_ROOT)

  return { controller, generate, invalidateCache }
}

/**
 * 这些用例直接驱动 `createHmrController` 的真源码（依赖注入 + 假定时器）。
 * 曾经这个文件在测试内**重写**了一遍 `isRouteFile` / `scheduleRebuild`，
 * 副本与真身背离 5 处（防抖值、忽略规则条数、扩展名来源、目录归属判定、重入保护），
 * 其中一条断言还与真身相反 —— 本文件改为真源码测试后，上述每一项都有对应用例。
 */
describe('vite-plugin/hmr-controller - HMR 调度（真源码）', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('防抖间隔与 utils/constants 一致（常量改了这里必须同步）', () => {
    expect(HMR_DEBOUNCE_MS).toBe(DEBOUNCE_MS)
  })

  describe('scheduleRebuild 的准入条件', () => {
    it('resolvePaths 之前一律不调度', () => {
      const { controller } = createHarness({ resolved: false })
      expect(controller.scheduleRebuild(inside('about', 'index.vue'))).toBe(
        false
      )
    })

    it('configResolved 之前（取不到生成参数）不调度', () => {
      const { controller } = createHarness({ hasParams: false })
      expect(controller.scheduleRebuild(inside('about', 'index.vue'))).toBe(
        false
      )
    })

    it('pages 目录之外的文件不调度', () => {
      const { controller } = createHarness()
      expect(controller.scheduleRebuild('/elsewhere/about.vue')).toBe(false)
      expect(controller.scheduleRebuild(inside('..', 'outside.vue'))).toBe(
        false
      )
    })

    it('目录归属按路径段判定：views-something 不算 views 内', () => {
      const { controller } = createHarness()
      // 复刻版用的是 filePath.startsWith(resolvedPagesDir)，这里会误判为 true
      expect(
        controller.scheduleRebuild(sibling('views-something', 'about.vue'))
      ).toBe(false)
    })

    it('目录归属按路径段判定：深层嵌套页面算 views 内', () => {
      const { controller } = createHarness()
      expect(
        controller.scheduleRebuild(inside('a', 'b', 'c', 'index.vue'))
      ).toBe(true)
    })
  })

  describe('路由文件识别：扩展名取自 adapter', () => {
    it('Vue：.vue 命中，.tsx 不命中', () => {
      const { controller } = createHarness({ framework: 'vue' })
      expect(controller.scheduleRebuild(inside('about', 'index.vue'))).toBe(
        true
      )
      expect(controller.scheduleRebuild(inside('about', 'index.tsx'))).toBe(
        false
      )
    })

    it('React：.tsx / .jsx 命中，.vue 不命中', () => {
      const { controller } = createHarness({ framework: 'react' })
      expect(controller.scheduleRebuild(inside('home', 'index.tsx'))).toBe(true)
      expect(controller.scheduleRebuild(inside('home', 'index.jsx'))).toBe(true)
      expect(controller.scheduleRebuild(inside('home', 'index.vue'))).toBe(
        false
      )
    })

    it('配置文件按 configPattern 命中，其它 meta 后缀不命中', () => {
      const { controller } = createHarness()
      expect(
        controller.scheduleRebuild(inside('about', 'index.config.ts'))
      ).toBe(true)
      expect(
        controller.scheduleRebuild(inside('about', 'index.config.tsx'))
      ).toBe(true)
      expect(controller.scheduleRebuild(inside('about', 'index.meta.ts'))).toBe(
        false
      )
    })

    it('样式 / 图片 / 数据文件都不命中', () => {
      const { controller } = createHarness()
      for (const name of ['style.css', 'logo.png', 'data.json', 'README.md']) {
        expect(controller.scheduleRebuild(inside('about', name))).toBe(false)
      }
    })
  })

  describe('忽略规则（HMR_IGNORE_PATTERNS 全部命中）', () => {
    it('node_modules / .git / .DS_Store / 编辑器临时文件 / Thumbs.db', () => {
      const { controller } = createHarness()

      const ignored = [
        inside('node_modules', 'some-pkg', 'index.vue'),
        inside('.git', 'HEAD'),
        inside('.DS_Store'),
        inside('about', 'index.vue~'),
        inside('about', '.index.vue.swp'),
        inside('about', 'index.vue.tmp'),
        // 第 7 条：复刻版的忽略清单只有 6 条，缺的就是这条
        inside('about', 'Thumbs.db')
      ]

      for (const file of ignored) {
        expect(controller.scheduleRebuild(file)).toBe(false)
      }
    })
  })

  describe('防抖与重建调度', () => {
    it('单文件变更在防抖窗口届满后才生成，且只生成一次', async () => {
      const { controller, generate } = createHarness()
      expect(controller.scheduleRebuild(inside('about', 'index.vue'))).toBe(
        true
      )

      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS - 1)
      expect(generate).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(1)
      expect(generate).toHaveBeenCalledTimes(1)
    })

    it('独立配置模块变更：不在 pagesDir 内也调度，并强制全量生成', async () => {
      const moduleFile = path.join(
        PROJECT_ROOT,
        'src/shared',
        'detail.route.ts'
      )
      const { controller, generate } = createHarness({
        isRouteConfigModule: file => file === moduleFile
      })

      expect(controller.scheduleRebuild(moduleFile)).toBe(true)
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)

      expect(generate).toHaveBeenCalledTimes(1)
      expect(generate.mock.calls[0][0]).toMatchObject({
        incremental: false,
        changedFiles: []
      })
    })

    it('未被页面引用的普通文件仍不调度', () => {
      const { controller } = createHarness({
        isRouteConfigModule: () => false
      })

      expect(
        controller.scheduleRebuild(
          path.join(PROJECT_ROOT, 'src/shared', 'detail.route.ts')
        )
      ).toBe(false)
    })

    it('普通路由文件仍走增量生成', async () => {
      const { controller, generate } = createHarness()

      controller.scheduleRebuild(inside('about', 'index.vue'))
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)

      expect(generate.mock.calls[0][0]).toMatchObject({ incremental: true })
    })

    it('窗口内的连续变更合并为一次生成（含新增的变更文件）', async () => {
      const { controller, generate } = createHarness()

      controller.scheduleRebuild(inside('about', 'index.vue'))
      await vi.advanceTimersByTimeAsync(50)
      controller.scheduleRebuild(inside('about', 'index.config.ts'))
      await vi.advanceTimersByTimeAsync(50)
      controller.scheduleRebuild(inside('home', 'index.vue'))
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)

      expect(generate).toHaveBeenCalledTimes(1)
      expect(generate.mock.calls[0][0].changedFiles?.slice().sort()).toEqual(
        [
          inside('about', 'index.vue'),
          inside('about', 'index.config.ts'),
          inside('home', 'index.vue')
        ].sort()
      )
    })

    it('生成前对每个变更文件失效缓存', async () => {
      const { controller, invalidateCache } = createHarness()

      controller.scheduleRebuild(inside('about', 'index.vue'))
      controller.scheduleRebuild(inside('home', 'index.config.ts'))
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)

      expect(invalidateCache.mock.calls.map(call => call[0]).sort()).toEqual(
        [inside('about', 'index.vue'), inside('home', 'index.config.ts')].sort()
      )
    })

    it('被忽略的文件既不触发重建，也不失效缓存', async () => {
      const { controller, generate, invalidateCache } = createHarness()

      controller.scheduleRebuild(inside('about', 'style.css'))
      controller.scheduleRebuild(inside('about', 'Thumbs.db'))
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS * 2)

      expect(generate).not.toHaveBeenCalled()
      expect(invalidateCache).not.toHaveBeenCalled()
    })

    it('生成参数透传：projectRoot / framework 保留，并可标记增量', async () => {
      const { controller, generate } = createHarness({ framework: 'react' })

      controller.scheduleRebuild(inside('about', 'index.tsx'))
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)

      expect(generate).toHaveBeenCalledTimes(1)
      expect(generate.mock.calls[0][0]).toMatchObject({
        framework: 'react',
        projectRoot: PROJECT_ROOT,
        pagesDir: PAGES_DIR,
        incremental: true
      })
    })
  })

  describe('重入保护', () => {
    it('生成未结束时到来的变更被排队，不会并发执行', async () => {
      const { controller, generate } = createHarness()
      const resolvers: Array<() => void> = []
      generate.mockImplementation(
        () =>
          new Promise<void>(resolve => {
            resolvers.push(resolve)
          })
      )

      controller.scheduleRebuild(inside('a', 'index.vue'))
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
      expect(generate).toHaveBeenCalledTimes(1)

      controller.scheduleRebuild(inside('b', 'index.vue'))
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
      expect(generate).toHaveBeenCalledTimes(1)

      resolvers[0]()
      await vi.advanceTimersByTimeAsync(0)

      expect(generate).toHaveBeenCalledTimes(2)
      expect(generate.mock.calls[1][0].changedFiles).toEqual([
        inside('b', 'index.vue')
      ])
    })

    it('一次生成失败不会卡住后续调度（isGenerating 被复位）', async () => {
      const { controller, generate } = createHarness()
      generate.mockRejectedValueOnce(new Error('boom'))

      controller.scheduleRebuild(inside('a', 'index.vue'))
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
      expect(generate).toHaveBeenCalledTimes(1)

      controller.scheduleRebuild(inside('b', 'index.vue'))
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
      expect(generate).toHaveBeenCalledTimes(2)
    })
  })
})
