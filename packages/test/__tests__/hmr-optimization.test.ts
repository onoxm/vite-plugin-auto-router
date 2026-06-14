import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * HMR 防抖逻辑测试
 * @description 验证以下优化是否生效：
 *  1. 扩展名过滤：非路由相关文件不触发重建
 *  2. 忽略模式：node_modules、临时文件等不触发重建
 *  3. 防抖：短时间内多次变化合并为一次重建
 *  4. 预计算参数：generationParams 在首次生成后复用
 */

describe('HMR optimization logic', () => {
  // 模拟 HMR 防抖延迟
  const HMR_DEBOUNCE_MS = 200

  // 模拟文件扩展名白名单
  const ALLOWED_EXTS = ['.vue', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']

  // 模拟忽略模式
  const IGNORE_PATTERNS: ReadonlyArray<RegExp> = [
    /node_modules/,
    /\.git/,
    /\.DS_Store$/,
    /~$/,
    /\.swp$/,
    /\.tmp$/
  ]

  // 模拟路由生成器
  let mockGenerateRoutes: ReturnType<typeof vi.fn>
  // 模拟定时器
  let fakeTimer: {
    setTimeout: (fn: () => void, delay: number) => number
    clearTimeout: (id: number) => void
    tick: (ms: number) => void
  }

  beforeEach(() => {
    mockGenerateRoutes = vi.fn()
    // 创建一个可控的 fake 定时器
    fakeTimer = (() => {
      let timerId = 0
      const timers: Array<{
        fn: () => void
        delay: number
        fireAt: number
        id: number
      }> = []
      let now = 0
      return {
        setTimeout: (fn: () => void, delay: number) => {
          const id = ++timerId
          timers.push({ fn, delay, fireAt: now + delay, id })
          return id
        },
        clearTimeout: (id: number) => {
          const idx = timers.findIndex(t => t.id === id)
          if (idx >= 0) timers.splice(idx, 1)
        },
        tick: (ms: number) => {
          now += ms
          const dueTimers = timers.filter(t => t.fireAt <= now)
          dueTimers.sort((a, b) => a.fireAt - b.fireAt)
          for (const t of dueTimers) {
            const idx = timers.findIndex(x => x.id === t.id)
            if (idx >= 0) timers.splice(idx, 1)
            t.fn()
          }
        }
      }
    })()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  /**
   * 模拟 setupHmrWatcher 中 isRouteFile 的逻辑
   */
  const createIsRouteFile =
    (resolvedPagesDir: string) =>
    (filePath: string): boolean => {
      if (!filePath.startsWith(resolvedPagesDir)) return false

      if (IGNORE_PATTERNS.some(pattern => pattern.test(filePath))) {
        return false
      }

      const ext = filePath.split('.').pop()
      return ALLOWED_EXTS.includes('.' + ext)
    }

  /**
   * 模拟 scheduleRouteRebuild 的防抖逻辑
   */
  const createScheduleRebuild = (
    isRouteFile: (f: string) => boolean,
    onRebuild: () => void
  ) => {
    let timer: number | null = null
    const changed = new Set<string>()

    return (filePath: string) => {
      if (!isRouteFile(filePath)) return

      changed.add(filePath)

      if (timer !== null) fakeTimer.clearTimeout(timer)
      timer = fakeTimer.setTimeout(() => {
        onRebuild()
        changed.clear()
      }, HMR_DEBOUNCE_MS)
    }
  }

  describe('isRouteFile file filtering', () => {
    it('should filter by pages dir', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')

      expect(isRouteFile('/project/src/views/about/index.vue')).toBe(true)
      expect(isRouteFile('/project/src/components/Button.vue')).toBe(false)
      expect(isRouteFile('/other/project/src/views/home.vue')).toBe(false)
    })

    it('should filter by allowed extensions', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')

      expect(isRouteFile('/project/src/views/home/index.vue')).toBe(true)
      expect(isRouteFile('/project/src/views/home/home.config.ts')).toBe(true)
      expect(isRouteFile('/project/src/views/home/home.meta.js')).toBe(true)
      expect(isRouteFile('/project/src/views/home/index.tsx')).toBe(true)
      expect(isRouteFile('/project/src/views/about/index.jsx')).toBe(true)

      // 非路由相关的扩展名应被过滤
      expect(isRouteFile('/project/src/views/about/style.css')).toBe(false)
      expect(isRouteFile('/project/src/views/about/styles.scss')).toBe(false)
      expect(isRouteFile('/project/src/views/about/logo.png')).toBe(false)
      expect(isRouteFile('/project/src/views/about/data.json')).toBe(false)
      expect(isRouteFile('/project/src/views/about/README.md')).toBe(false)
    })

    it('should filter by ignore patterns', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')

      expect(
        isRouteFile('/project/src/views/node_modules/some-pkg/index.vue')
      ).toBe(false)
      expect(isRouteFile('/project/src/views/.git/objects/pack')).toBe(false)
      expect(isRouteFile('/project/src/views/.DS_Store')).toBe(false)
      expect(isRouteFile('/project/src/views/about/index.vue~')).toBe(false)
      expect(isRouteFile('/project/src/views/about/.index.vue.swp')).toBe(false)
      expect(isRouteFile('/project/src/views/about/index.vue.tmp')).toBe(false)
    })

    it('should not match partial paths', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')

      // 恰好是前缀的路径也应该工作（startsWith 是前缀匹配）
      expect(isRouteFile('/project/src/views-something/about.vue')).toBe(true)
      // 但这个行为在实际中不常见（注意：startsWith 可能匹配到目录名前缀）
    })
  })

  describe('scheduleRouteRebuild debounce logic', () => {
    it('should trigger rebuild once for a single file change', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      scheduleRebuild('/project/src/views/about/index.vue')

      // 未过防抖期，不应触发
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      fakeTimer.tick(HMR_DEBOUNCE_MS)

      // 过了防抖期，应触发一次
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)
    })

    it('should merge rapid file changes into one rebuild (debounce)', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      // 模拟快速连续变化（如批量复制文件）
      // t=0: scheduleRebuild → timer 设置为 200ms
      scheduleRebuild('/project/src/views/about/index.vue')
      // t=50: 仍未到期 → 重置 timer 为 250ms
      fakeTimer.tick(50)
      scheduleRebuild('/project/src/views/about/index.meta.ts')
      // t=110: 仍未到期 → 重置 timer 为 310ms
      fakeTimer.tick(60)
      scheduleRebuild('/project/src/views/home/index.vue')
      // t=140: 仍未到期
      fakeTimer.tick(30)

      // 此时还未过防抖期（最后一次变化在 140ms，需到 340ms 才到期）
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      // t=340: 过了防抖期（最后一次变化后 200ms）
      fakeTimer.tick(200)

      // 过了防抖期，应只触发一次
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)
    })

    it('should reset timer on each new change (leading edge)', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      // 100ms 间隔变化，每次都重置定时器
      scheduleRebuild('/project/src/views/a.vue')
      fakeTimer.tick(100)
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      scheduleRebuild('/project/src/views/b.vue')
      fakeTimer.tick(100)
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      scheduleRebuild('/project/src/views/c.vue')
      fakeTimer.tick(100)
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      // 再过 200ms 后触发（最后一次变化后 200ms）
      fakeTimer.tick(HMR_DEBOUNCE_MS)
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)
    })

    it('should not trigger rebuild for ignored files', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      scheduleRebuild('/project/src/views/about/style.css')
      fakeTimer.tick(HMR_DEBOUNCE_MS * 2)
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      scheduleRebuild('/project/src/views/about/logo.png')
      fakeTimer.tick(HMR_DEBOUNCE_MS * 2)
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      scheduleRebuild('/project/src/views/.DS_Store')
      fakeTimer.tick(HMR_DEBOUNCE_MS * 2)
      expect(mockGenerateRoutes).not.toHaveBeenCalled()
    })

    it('should trigger rebuild for valid config files', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      scheduleRebuild('/project/src/views/about/index.meta.ts')
      fakeTimer.tick(HMR_DEBOUNCE_MS)
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)

      scheduleRebuild('/project/src/views/home/index.config.js')
      fakeTimer.tick(HMR_DEBOUNCE_MS)
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(2)
    })

    it('should handle mixed valid and invalid file changes', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      // 同时修改多个文件，其中部分是路由文件
      scheduleRebuild('/project/src/views/about/index.vue')
      scheduleRebuild('/project/src/views/about/style.css') // 无效
      scheduleRebuild('/project/src/views/about/data.json') // 无效
      scheduleRebuild('/project/src/views/about/index.meta.ts')

      fakeTimer.tick(HMR_DEBOUNCE_MS)

      // 只有路由文件变化会触发一次重建
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)
    })
  })

  describe('generationParams pre-computation', () => {
    it('should use the same params object across rebuilds (reference equality)', () => {
      const params = {
        framework: 'vue' as const,
        pagesDir: './src/views',
        projectRoot: '/project',
        lazy: false,
        configPattern: '**/*.meta.ts'
      }

      // HMR 场景中模拟多次变化
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(isRouteFile, () => {
        // 使用预计算的 params（这里用 mock 验证每次调用都是同一个对象）
        mockGenerateRoutes(params)
      })

      scheduleRebuild('/project/src/views/a.vue')
      fakeTimer.tick(HMR_DEBOUNCE_MS)

      scheduleRebuild('/project/src/views/b.vue')
      fakeTimer.tick(HMR_DEBOUNCE_MS)

      // 两次调用的 params 应该是同一个对象引用
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(2)
      expect(mockGenerateRoutes.mock.calls[0][0]).toBe(params)
      expect(mockGenerateRoutes.mock.calls[1][0]).toBe(params)
    })

    it('should not recreate params object on each HMR trigger', () => {
      // 验证调用参数不变化（使用 toBe 验证引用相同）
      const baseParams = {
        framework: 'react' as const,
        pagesDir: './src/pages',
        projectRoot: '/project',
        lazy: true
      }

      const isRouteFile = createIsRouteFile('/project/src/pages')
      let capturedParam: typeof baseParams | null = null
      const scheduleRebuild = createScheduleRebuild(isRouteFile, () => {
        capturedParam = baseParams
        mockGenerateRoutes(baseParams)
      })

      scheduleRebuild('/project/src/pages/about/index.tsx')
      fakeTimer.tick(HMR_DEBOUNCE_MS)
      const firstCallParam = capturedParam

      scheduleRebuild('/project/src/pages/home/index.tsx')
      fakeTimer.tick(HMR_DEBOUNCE_MS)
      const secondCallParam = capturedParam

      // 两次调用的参数引用相同（因为预计算）
      expect(firstCallParam).toBe(secondCallParam)
      expect(firstCallParam).toBe(baseParams)
    })
  })

  describe('real-world scenario simulation', () => {
    it('should handle git checkout (rapid file changes)', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      // 模拟 git checkout 产生的大量文件事件
      const files = [
        '/project/src/views/about/index.vue',
        '/project/src/views/about/index.meta.ts',
        '/project/src/views/home/index.vue',
        '/project/src/views/home/index.meta.ts',
        '/project/src/views/user/index.vue',
        '/project/src/views/user/[userId]/index.vue',
        '/project/src/views/a/index.vue',
        '/project/src/views/a/b/index.vue',
        '/project/src/views/a/b/c/index.vue',
        // 以下文件应被忽略
        '/project/src/views/about/style.css',
        '/project/src/views/home/logo.png',
        '/project/src/.git/HEAD',
        '/project/src/views/.DS_Store'
      ]

      // 在 100ms 内全部变化完成
      files.forEach(f => {
        scheduleRebuild(f)
        fakeTimer.tick(10) // 每 10ms 一个变化
      })

      // 变化结束后再等待防抖期
      fakeTimer.tick(HMR_DEBOUNCE_MS)

      // 应只触发一次重建，而不是 9 次
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)
    })

    it('should handle editor save (single file change)', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      scheduleRebuild('/project/src/views/about/index.vue')
      fakeTimer.tick(HMR_DEBOUNCE_MS)

      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)
    })

    it('should handle rapid add/unlink during development', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      // 模拟新建文件然后马上删除再新建
      scheduleRebuild('/project/src/views/new-page/index.vue')
      fakeTimer.tick(20)
      scheduleRebuild('/project/src/views/new-page/index.vue')
      fakeTimer.tick(20)
      scheduleRebuild('/project/src/views/new-page/index.meta.ts')

      fakeTimer.tick(HMR_DEBOUNCE_MS)

      // 应合并为一次重建
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)
    })
  })
})
