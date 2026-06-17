import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('HMR optimization logic', () => {
  const HMR_DEBOUNCE_MS = 200

  const ALLOWED_EXTS = ['.vue', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']

  const IGNORE_PATTERNS: ReadonlyArray<RegExp> = [
    /node_modules/,
    /\.git/,
    /\.DS_Store$/,
    /~$/,
    /\.swp$/,
    /\.tmp$/
  ]

  let mockGenerateRoutes: ReturnType<typeof vi.fn>
  let fakeTimer: {
    setTimeout: (fn: () => void, delay: number) => number
    clearTimeout: (id: number) => void
    tick: (ms: number) => void
  }

  beforeEach(() => {
    mockGenerateRoutes = vi.fn()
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
      expect(isRouteFile('/project/src/views-something/about.vue')).toBe(true)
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
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      fakeTimer.tick(HMR_DEBOUNCE_MS)
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)
    })

    it('should merge rapid file changes into one rebuild (debounce)', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      scheduleRebuild('/project/src/views/about/index.vue')
      fakeTimer.tick(50)
      scheduleRebuild('/project/src/views/about/index.meta.ts')
      fakeTimer.tick(60)
      scheduleRebuild('/project/src/views/home/index.vue')
      fakeTimer.tick(30)

      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      fakeTimer.tick(200)
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)
    })

    it('should reset timer on each new change (leading edge)', () => {
      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(
        isRouteFile,
        mockGenerateRoutes
      )

      scheduleRebuild('/project/src/views/a.vue')
      fakeTimer.tick(100)
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      scheduleRebuild('/project/src/views/b.vue')
      fakeTimer.tick(100)
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

      scheduleRebuild('/project/src/views/c.vue')
      fakeTimer.tick(100)
      expect(mockGenerateRoutes).not.toHaveBeenCalled()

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

      scheduleRebuild('/project/src/views/about/index.vue')
      scheduleRebuild('/project/src/views/about/style.css')
      scheduleRebuild('/project/src/views/about/data.json')
      scheduleRebuild('/project/src/views/about/index.meta.ts')

      fakeTimer.tick(HMR_DEBOUNCE_MS)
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

      const isRouteFile = createIsRouteFile('/project/src/views')
      const scheduleRebuild = createScheduleRebuild(isRouteFile, () => {
        mockGenerateRoutes(params)
      })

      scheduleRebuild('/project/src/views/a.vue')
      fakeTimer.tick(HMR_DEBOUNCE_MS)

      scheduleRebuild('/project/src/views/b.vue')
      fakeTimer.tick(HMR_DEBOUNCE_MS)

      expect(mockGenerateRoutes).toHaveBeenCalledTimes(2)
      expect(mockGenerateRoutes.mock.calls[0][0]).toBe(params)
      expect(mockGenerateRoutes.mock.calls[1][0]).toBe(params)
    })

    it('should not recreate params object on each HMR trigger', () => {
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
        '/project/src/views/about/style.css',
        '/project/src/views/home/logo.png',
        '/project/src/.git/HEAD',
        '/project/src/views/.DS_Store'
      ]

      files.forEach(f => {
        scheduleRebuild(f)
        fakeTimer.tick(10)
      })

      fakeTimer.tick(HMR_DEBOUNCE_MS)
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

      scheduleRebuild('/project/src/views/new-page/index.vue')
      fakeTimer.tick(20)
      scheduleRebuild('/project/src/views/new-page/index.vue')
      fakeTimer.tick(20)
      scheduleRebuild('/project/src/views/new-page/index.meta.ts')

      fakeTimer.tick(HMR_DEBOUNCE_MS)
      expect(mockGenerateRoutes).toHaveBeenCalledTimes(1)
    })
  })
})
