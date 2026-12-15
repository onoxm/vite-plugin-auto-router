import { describe, expect, it } from 'vitest'
import {
  reactAdapter,
  vueAdapter
} from '../../../plugin/src/core/framework-adapters'
// 直引各符号的真实归属模块：routes-builder 的转发层已删除（见其文件头注释）
import { buildRouteTree } from '../../../plugin/src/core/route-tree'
import {
  extractGroupChain,
  getAncestorDirs,
  getBasename,
  getComponentExt,
  getCompPathFromConfig,
  getConfigFileName,
  getDirname,
  getLayoutDir,
  getRawDirFromConfig,
  getRawPathFromConfig,
  findPairedComponentPath,
  isGroupSegment,
  isLayoutFileName,
  isLayoutPath,
  isLegacyLayoutFileName,
  normalizePath,
  stripGroupSegments
} from '../../../plugin/src/core/route-paths'
import {
  cleanIsRoot,
  removeEmptyChildren,
  replacePaths,
  stripInternalFields
} from '../../../plugin/src/core/route-transforms'
import {
  applyLayouts,
  createBaseRoutes,
  formatRoutes,
  wrapGroupLayouts,
  type FrameworkConfig,
  type RouteObject
} from '../../../plugin/src/core/routes-builder'
import type { PageConfigBase } from '../../../plugin/src/core/scanner'

describe('core/routes', () => {
  describe('Framework configs', () => {
    it('reactAdapter should be correctly defined', () => {
      expect(reactAdapter.componentKey).toBe('element')
      expect(reactAdapter.notFoundPath).toBe('/*')
      expect(reactAdapter.indexKey).toBe('index')
      expect(reactAdapter.indexValue).toBe(true)
    })

    it('vueAdapter should be correctly defined', () => {
      expect(vueAdapter.componentKey).toBe('component')
      expect(vueAdapter.notFoundPath).toBe('/:pathMatch(.*)*')
      expect(vueAdapter.indexKey).toBe('path')
      expect(vueAdapter.indexValue).toBe('')
    })

    /**
     * 契约：Vue 的组件过滤只保留 `index.vue` 与顶层文件，这会连嵌套布局一起丢。
     * `__layout__.vue` 需要单独放行，否则 `order/__layout__.vue` 静默消失，
     * 布局功能在 Vue 侧对嵌套目录完全失效。
     */
    it('vueAdapter.filterComponentFiles 放行嵌套目录里的 __layout__.vue', () => {
      const filter = vueAdapter.filterComponentFiles!
      const files = [
        'src/views/index.vue',
        'src/views/about.vue',
        'src/views/about/index.vue',
        'src/views/order/__layout__.vue',
        'src/views/order/detail.vue',
        'src/views/(marketing)/__layout__.vue'
      ]

      expect(filter('src/views', files)).toEqual([
        'src/views/index.vue',
        'src/views/about.vue',
        'src/views/about/index.vue',
        'src/views/order/__layout__.vue',
        'src/views/(marketing)/__layout__.vue'
      ])
    })

    /**
     * 契约：组件声明块的输出条件只剩「列表非空」一条。
     * 原实现另有一个框架开关 `hasComponentList`（React true / Vue false），
     * 它对本适配器恒假、而 Vue 侧根本没有 generateComponentList（列表恒空），
     * 因此该开关从未改变过行为 —— 已删除。删除的安全前提正是下面这条断言：
     * 将来若给 Vue 补上组件声明生成，它会变红，提醒回来重新定义输出条件
     * （不要只是把开关加回来了事）。
     */
    it('Vue 不提供 generateComponentList（组件声明块恒为空）', () => {
      expect(vueAdapter.generateComponentList).toBeUndefined()
    })

    it('React 提供 generateComponentList（对照，证明上一条断言有判别力）', () => {
      expect(typeof reactAdapter.generateComponentList).toBe('function')
    })
  })

  describe('getBasename function', () => {
    it('should extract basename from simple file path', () => {
      expect(getBasename('/pages/index.tsx')).toBe('index.tsx')
    })

    it('should extract basename with extension filter', () => {
      expect(getBasename('/pages/index.tsx', '.tsx')).toBe('index')
    })

    it('should handle nested directory paths', () => {
      expect(getBasename('/pages/user/detail.tsx', '.tsx')).toBe('detail')
    })

    it('should return unchanged when extension does not match', () => {
      expect(getBasename('/pages/index.tsx', '.vue')).toBe('index.tsx')
    })

    it('should handle file at root level', () => {
      expect(getBasename('index.tsx', '.tsx')).toBe('index')
    })

    it('should handle empty extension filter', () => {
      expect(getBasename('/pages/index.tsx', '')).toBe('index.tsx')
    })

    it('should handle multi-dot filename', () => {
      expect(getBasename('/pages/detail.config.ts', '.config.ts')).toBe(
        'detail'
      )
    })
  })

  describe('getDirname function', () => {
    it('should extract directory from file path', () => {
      expect(getDirname('/pages/index.tsx')).toBe('/pages')
    })

    it('should handle nested directories', () => {
      expect(getDirname('/pages/user/detail.tsx')).toBe('/pages/user')
    })

    it('should handle deeply nested directories', () => {
      expect(getDirname('/pages/user/settings/account.tsx')).toBe(
        '/pages/user/settings'
      )
    })

    it('should return empty string for root-level file', () => {
      expect(getDirname('index.tsx')).toBe('')
    })

    it('should return empty string for single directory', () => {
      expect(getDirname('/index.tsx')).toBe('')
    })
  })

  describe('getComponentExt function', () => {
    it('should return ts extension for TS (React)', () => {
      expect(getComponentExt({ ts: '.tsx', js: '.jsx' }, true)).toBe('.tsx')
    })

    it('should return js extension for JS (React)', () => {
      expect(getComponentExt({ ts: '.tsx', js: '.jsx' }, false)).toBe('.jsx')
    })

    it('should return the same extension for both modes (Vue)', () => {
      expect(getComponentExt({ ts: '.vue', js: '.vue' }, true)).toBe('.vue')
      expect(getComponentExt({ ts: '.vue', js: '.vue' }, false)).toBe('.vue')
    })
  })

  describe('getConfigFileName function', () => {
    it('should generate config filename for React TS component', () => {
      const result = getConfigFileName(
        '/pages/index.tsx',
        true,
        reactAdapter as FrameworkConfig,
        '.config.'
      )
      expect(result).toBe('/pages/index.config.ts')
    })

    it('should generate config filename for React JS component', () => {
      const result = getConfigFileName(
        '/pages/index.jsx',
        false,
        reactAdapter as FrameworkConfig,
        '.config.'
      )
      expect(result).toBe('/pages/index.config.js')
    })

    it('should generate config filename for Vue TS component', () => {
      const result = getConfigFileName(
        '/pages/index.vue',
        true,
        vueAdapter as FrameworkConfig,
        '.config.'
      )
      expect(result).toBe('/pages/index.config.ts')
    })

    it('should generate config filename for nested component', () => {
      const result = getConfigFileName(
        '/pages/user/detail.tsx',
        true,
        reactAdapter as FrameworkConfig,
        '.config.'
      )
      expect(result).toBe('/pages/user/detail.config.ts')
    })

    it('should use custom identifier', () => {
      const result = getConfigFileName(
        '/pages/index.tsx',
        true,
        reactAdapter as FrameworkConfig,
        '.meta.'
      )
      expect(result).toBe('/pages/index.meta.ts')
    })
  })

  describe('getCompPathFromConfig function', () => {
    it('should get component path from config file (React index — returns index.ts)', () => {
      const result = getCompPathFromConfig(
        '/pages/index.config.ts',
        true,
        reactAdapter as FrameworkConfig,
        '.config.'
      )
      expect(result).toBe('/pages/index.ts')
    })

    it('should get component path from config file (React non-index)', () => {
      const result = getCompPathFromConfig(
        '/pages/about.config.ts',
        true,
        reactAdapter as FrameworkConfig,
        '.config.'
      )
      expect(result).toBe('/pages/about.tsx')
    })

    it('should get component path from config file (Vue non-index)', () => {
      const result = getCompPathFromConfig(
        '/pages/about.config.ts',
        true,
        vueAdapter as FrameworkConfig,
        '.config.'
      )
      expect(result).toBe('/pages/about.vue')
    })

    it('should get component path for JS variant', () => {
      const result = getCompPathFromConfig(
        '/pages/about.config.js',
        false,
        reactAdapter as FrameworkConfig,
        '.config.'
      )
      expect(result).toBe('/pages/about.jsx')
    })

    it('should get component path from config file (JS index)', () => {
      const result = getCompPathFromConfig(
        '/pages/index.config.js',
        false,
        reactAdapter as FrameworkConfig,
        '.config.'
      )
      expect(result).toBe('/pages/index.js')
    })

    it('should throw when configPath does not end with configExt', () => {
      expect(() =>
        getCompPathFromConfig(
          '/pages/about.tsx',
          true,
          reactAdapter as FrameworkConfig,
          '.config.'
        )
      ).toThrow(/expected path ending with/)
    })
  })

  describe('findPairedComponentPath function', () => {
    it('should strip config suffix and try component extensions in order', () => {
      const existing = new Set(['/pages/about.tsx'])
      expect(
        findPairedComponentPath(
          '/pages/about.config.ts',
          ['.config.ts'],
          ['.jsx', '.tsx'],
          candidate => existing.has(candidate)
        )
      ).toBe('/pages/about.tsx')
    })

    it('should support index config files', () => {
      expect(
        findPairedComponentPath(
          '/pages/user/index.config.ts',
          ['.config.ts'],
          ['.jsx'],
          () => true
        )
      ).toBe('/pages/user/index.jsx')
    })

    it('should return null when the config suffix does not match', () => {
      expect(
        findPairedComponentPath(
          '/pages/about.meta.ts',
          ['.config.ts'],
          ['.tsx'],
          () => true
        )
      ).toBeNull()
    })

    it('should return null when no component candidate exists', () => {
      expect(
        findPairedComponentPath(
          '/pages/about.config.ts',
          ['.config.ts'],
          ['.tsx', '.jsx'],
          () => false
        )
      ).toBeNull()
    })
  })

  describe('getRawPathFromConfig function', () => {
    it('should extract raw path from index config', () => {
      expect(
        getRawPathFromConfig(
          '/pages/index.config.ts',
          '/pages',
          true,
          '.config.'
        )
      ).toBe('/')
    })

    it('should extract raw path from page config', () => {
      expect(
        getRawPathFromConfig(
          '/pages/about.config.ts',
          '/pages',
          true,
          '.config.'
        )
      ).toBe('/about')
    })

    it('should extract raw path from nested page config', () => {
      expect(
        getRawPathFromConfig(
          '/pages/user/detail.config.ts',
          '/pages',
          true,
          '.config.'
        )
      ).toBe('/user/detail')
    })

    it('should handle dynamic route parameters', () => {
      expect(
        getRawPathFromConfig(
          '/pages/user/[id].config.ts',
          '/pages',
          true,
          '.config.'
        )
      ).toBe('/user/[id]')
    })

    it('should handle JS variant', () => {
      expect(
        getRawPathFromConfig(
          '/pages/about.config.js',
          '/pages',
          false,
          '.config.'
        )
      ).toBe('/about')
    })

    it('should not strip a directory whose name merely starts with pagesDir', () => {
      // 旧实现为 `'/pages-old'.replace('/pages', '')` → '-old'，必须按路径段边界匹配
      expect(
        getRawPathFromConfig(
          '/pages-old/user.config.ts',
          '/pages',
          true,
          '.config.'
        )
      ).toBe('/pages-old/user')
    })

    it('should keep boundary check for index config', () => {
      expect(
        getRawPathFromConfig(
          '/src/pages-old/index.config.ts',
          '/src/pages',
          true,
          '.config.'
        )
      ).toBe('/src/pages-old')
    })

    it('should still strip pagesDir when it is a real path segment', () => {
      expect(
        getRawPathFromConfig(
          '/pages/pages-old/detail.config.ts',
          '/pages',
          true,
          '.config.'
        )
      ).toBe('/pages-old/detail')
    })

    it('should keep boundary check in fallback branch', () => {
      expect(
        getRawPathFromConfig('/app-old/x.conf.mts', '/app', true, '.conf.')
      ).toBe('/app-old/x.conf.mts')
    })

    it('should keep group segments in the raw path (stripping happens later)', () => {
      // 分组段必须原样留在 raw path 里：建树要用它做父节点索引，
      // 剥离推迟到输出阶段（见 stripGroupSegments）。改这里等于改了 D1 的约定。
      expect(
        getRawPathFromConfig(
          '/pages/(marketing)/pricing.config.ts',
          '/pages',
          true,
          '.config.'
        )
      ).toBe('/(marketing)/pricing')
    })
  })

  describe('route group helpers', () => {
    describe('isGroupSegment', () => {
      it('should recognize a group segment', () => {
        expect(isGroupSegment('(marketing)')).toBe(true)
        expect(isGroupSegment('(legal)')).toBe(true)
      })

      it('should reject non-group segments', () => {
        expect(isGroupSegment('marketing')).toBe(false)
        expect(isGroupSegment('[id]')).toBe(false)
        expect(isGroupSegment('')).toBe(false)
        expect(isGroupSegment('()')).toBe(false)
        expect(isGroupSegment('(a')).toBe(false)
        expect(isGroupSegment('(.)')).toBe(false)
        expect(isGroupSegment('(..)')).toBe(false)
        expect(isGroupSegment('(a(b))')).toBe(false)
      })
    })

    describe('stripGroupSegments', () => {
      it('should strip a top-level group', () => {
        expect(stripGroupSegments('/(marketing)/pricing')).toBe('/pricing')
      })

      it('should strip nested groups', () => {
        expect(stripGroupSegments('/(a)/(b)/x')).toBe('/x')
      })

      it('should keep the surrounding segments', () => {
        expect(stripGroupSegments('/order/(detail)/x')).toBe('/order/x')
      })

      it('should return the input unchanged when there is no group', () => {
        expect(stripGroupSegments('/user/detail')).toBe('/user/detail')
        expect(stripGroupSegments('/')).toBe('/')
        expect(stripGroupSegments('')).toBe('')
      })

      it('should not treat a bracketed dynamic segment as a group', () => {
        expect(stripGroupSegments('/user/[id]')).toBe('/user/[id]')
      })
    })

    describe('extractGroupChain', () => {
      it('should return group names in order', () => {
        expect(extractGroupChain('/(marketing)/(legal)/terms')).toEqual([
          'marketing',
          'legal'
        ])
      })

      it('should return an empty array when there is no group', () => {
        expect(extractGroupChain('/user/detail')).toEqual([])
        expect(extractGroupChain('/')).toEqual([])
      })
    })
  })

  describe('route groups (end-to-end)', () => {
    const build = (
      components: Record<string, string>,
      configs: Record<string, PageConfigBase>
    ) =>
      createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

    const format = (routes: ReturnType<typeof build>) =>
      formatRoutes(routes, reactAdapter as FrameworkConfig)

    it('should strip a top-level group from the final path', () => {
      const routes = build(
        { '/(marketing)/pricing.tsx': 'element(./pricing)' },
        { '/(marketing)/pricing.config.ts': {} }
      )

      expect(routes).toHaveLength(1)
      expect(routes[0].path).toBe('/pricing')
      expect(routes[0].groupChain).toEqual(['marketing'])
    })

    it('should strip nested groups and keep the full chain', () => {
      const routes = build(
        { '/(a)/(b)/x.tsx': 'element(./x)' },
        { '/(a)/(b)/x.config.ts': {} }
      )

      expect(routes[0].path).toBe('/x')
      expect(routes[0].groupChain).toEqual(['a', 'b'])
    })

    it('should keep groupChain on the route node, not push it into the index child', () => {
      const routes = build(
        { '/(marketing)/pricing.tsx': 'element(./pricing)' },
        { '/(marketing)/pricing.config.ts': {} }
      )

      const formatted = format(routes)
      expect(formatted[0].groupChain).toEqual(['marketing'])
      // 叶子页面不再拆出 index 子路由：页面配置留在节点自身，分组身份自然也留在这里
      expect(formatted[0].children).toBeUndefined()
      expect((formatted[0] as any).element).toBe('element(./pricing)')
    })

    it('should keep groupChain on the container node when the page has real children', () => {
      // 有真子节点时仍会拆出 index 子路由，此时分组身份必须留在外壳节点上
      const routes = build(
        {
          '/(marketing)/order.tsx': 'element(./marketing/order)',
          '/(marketing)/order/detail.tsx': 'element(./marketing/order/detail)'
        },
        {
          '/(marketing)/order.config.ts': {},
          '/(marketing)/order/detail.config.ts': {}
        }
      )

      const formatted = format(routes)
      const order = formatted[0]
      expect(order.path).toBe('/order')
      expect(order.groupChain).toEqual(['marketing'])

      const indexChild = order.children?.find(c => c.index === true)
      expect(indexChild).toBeDefined()
      expect(indexChild).not.toHaveProperty('groupChain')
      expect((indexChild as any).element).toBe('element(./marketing/order)')
    })

    it('should not write groupChain for a route without groups', () => {
      const routes = build(
        { '/about.tsx': 'element(./about)' },
        { '/about.config.ts': {} }
      )

      expect(routes[0].path).toBe('/about')
      expect(routes[0].groupChain).toBeUndefined()
    })

    it('should keep the tree shape identical to the equivalent plain path', () => {
      // `order/(detail)/x` 必须与 `order/x` 一样嵌在 `/order` 之下 ——
      // 分组目录对树形必须完全透明
      const shape = (routes: ReturnType<typeof build>) =>
        format(routes).map(r => ({
          path: r.path,
          children: r.children?.map(c => c.path)
        }))

      // React 的 index 组件按 `normalizedIndexExts` 归一化为 `index.ts`
      // （见 reactAdapter），组件映射必须用这个 key，否则 checkComponentExists 会丢弃它
      const plainBaseRoutes = build(
        {
          '/order/index.ts': 'element(./order/index)',
          '/order/x.tsx': 'element(./order/x)'
        },
        { '/order/index.config.ts': {}, '/order/x.config.ts': {} }
      )
      const groupedBaseRoutes = build(
        {
          '/order/index.ts': 'element(./order/index)',
          '/order/(detail)/x.tsx': 'element(./order/x)'
        },
        { '/order/index.config.ts': {}, '/order/(detail)/x.config.ts': {} }
      )
      const plain = shape(plainBaseRoutes)
      const grouped = shape(groupedBaseRoutes)

      // 核心不变量：分组目录对树形完全透明
      expect(grouped).toEqual(plain)
      // 且 `x` 确实嵌在 `/order` 之下，而不是被平铺成顶层 `/order/x`
      expect(grouped.map(r => r.path)).toEqual(['/order'])
      expect(grouped[0].children).toContain('x')
    })

    it('should report a conflict when two groups collapse to the same path', () => {
      const routes = build(
        { '/(a)/x.tsx': 'element(./a/x)', '/(b)/x.tsx': 'element(./b/x)' },
        { '/(a)/x.config.ts': {}, '/(b)/x.config.ts': {} }
      )

      expect(() => format(routes)).toThrow(/duplicate paths/)
    })

    it('should report a conflict between a group and a literal path that collapse to the same URL', () => {
      // `(order)/x` 的分组段不占 URL 段 → 最终路径 `/x`，
      // 与字面量文件 `/x.tsx` 撞车
      const routes = build(
        {
          '/(order)/x.tsx': 'element(./group-order/x)',
          '/x.tsx': 'element(./x)'
        },
        { '/(order)/x.config.ts': {}, '/x.config.ts': {} }
      )

      expect(() => format(routes)).toThrow(/duplicate paths/)
    })

    it('should throw when a 404 page lives inside a group', () => {
      const routes = build(
        { '/(marketing)/404.tsx': 'element(./marketing/404)' },
        { '/(marketing)/404.config.ts': {} }
      )

      expect(() => format(routes)).toThrow(
        /404\/notfound cannot live inside a route group/
      )
      // 报错要能定位到具体文件与分组，而不是一句笼统的「非法路由」
      expect(() => format(routes)).toThrow(/\(marketing\)/)
      expect(() => format(routes)).toThrow(/marketing\/404/)
    })

    it('should throw for a grouped notfound page too (case-insensitive)', () => {
      const routes = build(
        { '/(marketing)/NotFound.tsx': 'element(./marketing/nf)' },
        { '/(marketing)/NotFound.config.ts': {} }
      )

      expect(() => format(routes)).toThrow(
        /404\/notfound cannot live inside a route group/
      )
    })

    it('should still allow a top-level 404 page', () => {
      const routes = build(
        { '/404.tsx': 'element(./404)' },
        { '/404.config.ts': {} }
      )

      expect(() => format(routes)).not.toThrow()
    })

    it('should still allow a 404 page in a plain (non-group) subdirectory', () => {
      // 本次只约束分组；普通子目录的 404 行为保持原样
      const routes = build(
        { '/user/404.tsx': 'element(./user/404)' },
        { '/user/404.config.ts': {} }
      )

      expect(() => format(routes)).not.toThrow()
    })

    it('should support a group together with type: wrap', () => {
      const routes = build(
        {
          '/(marketing)/section.tsx': 'element(./section)',
          '/(marketing)/section/child.tsx': 'element(./section/child)'
        },
        {
          '/(marketing)/section.config.ts': { type: 'wrap' },
          '/(marketing)/section/child.config.ts': {}
        }
      )

      const section = format(routes).find(r => r.path === '/section')

      expect(section).toBeDefined()
      expect(section!.children?.some(c => c.path === 'child')).toBe(true)
    })
  })

  describe('normalizePath function', () => {
    it('should return path unchanged for normal route', () => {
      expect(normalizePath('/about', false, false, '/*')).toBe('/about')
    })

    it('should replace /home with / when keepHome is false', () => {
      expect(normalizePath('/home', false, false, '/*')).toBe('/')
    })

    it('should keep /home when keepHome is true', () => {
      expect(normalizePath('/home', true, false, '/*')).toBe('/home')
    })

    it('should replace /__root__ with / when keepRoot is false', () => {
      expect(normalizePath('/__root__', false, false, '/*')).toBe('/')
    })

    it('should keep /__root__ when keepRoot is true', () => {
      expect(normalizePath('/__root__', false, true, '/*')).toBe('/__root__')
    })

    it('should convert /404 to notFoundPath', () => {
      expect(normalizePath('/404', false, false, '/*')).toBe('/*')
    })

    it('should convert /notfound to notFoundPath (case-insensitive)', () => {
      expect(normalizePath('/notfound', false, false, '/*')).toBe('/*')
    })

    it('should convert /NOTFOUND to notFoundPath', () => {
      expect(normalizePath('/NOTFOUND', false, false, '/*')).toBe('/*')
    })

    it('should use Vue notFoundPath', () => {
      expect(normalizePath('/404', false, false, '/:pathMatch(.*)*')).toBe(
        '/:pathMatch(.*)*'
      )
    })
  })

  describe('replacePaths function', () => {
    it('should return unchanged routes if no replacePath', () => {
      const routes: RouteObject[] = [{ path: '/test' }]
      const result = replacePaths(routes)
      expect(result).toEqual(routes)
    })

    it('should replace paths with replacePath property', () => {
      const routes: RouteObject[] = [{ path: '/original', replacePath: '/new' }]
      const result = replacePaths(routes)
      expect(result[0].path).toBe('/new')
      expect(result[0]).not.toHaveProperty('replacePath')
    })

    it('should replace paths with [currentPath] placeholder', () => {
      const routes: RouteObject[] = [
        { path: '/test', replacePath: '/[currentPath]/modified' }
      ]
      const result = replacePaths(routes)
      expect(result[0].path).toBe('/test/modified')
    })

    it('should handle nested routes', () => {
      const routes: RouteObject[] = [
        {
          path: '/parent',
          children: [{ path: '/child', replacePath: '/child-replaced' }]
        }
      ]
      const result = replacePaths(routes)
      expect(result[0].children?.[0].path).toBe('/child-replaced')
    })

    it('should handle empty array', () => {
      expect(replacePaths([])).toEqual([])
    })

    it('should preserve other route properties when replacing', () => {
      const routes: RouteObject[] = [
        { path: '/a', replacePath: '/b', meta: { title: 'test' } }
      ]
      const result = replacePaths(routes)
      expect(result[0].path).toBe('/b')
      expect((result[0] as any).meta).toEqual({ title: 'test' })
    })

    it('should handle route with children but no replacePath', () => {
      const routes: RouteObject[] = [
        { path: '/parent', children: [{ path: '/child' }] }
      ]
      const result = replacePaths(routes)
      expect(result[0].path).toBe('/parent')
      expect(result[0].children?.[0].path).toBe('/child')
    })
  })

  describe('cleanIsRoot function', () => {
    it('should remove isRoot property from routes', () => {
      const route: RouteObject & { isRoot?: boolean } = {
        path: '/',
        isRoot: true,
        element: 'test'
      }
      const cleaned = cleanIsRoot(route)
      expect(cleaned).not.toHaveProperty('isRoot')
      expect(cleaned.path).toBe('/')
      expect(cleaned.element).toBe('test')
    })

    it('should remove isRoot property from nested routes', () => {
      const route: RouteObject & { isRoot?: boolean } = {
        path: '/',
        isRoot: true,
        children: [{ path: '/child', isRoot: false }]
      }
      const cleaned = cleanIsRoot(route)
      expect(cleaned).not.toHaveProperty('isRoot')
      expect(cleaned.children?.[0]).not.toHaveProperty('isRoot')
    })

    it('should handle route without isRoot property', () => {
      const route: RouteObject = { path: '/test', element: 'el' }
      const cleaned = cleanIsRoot(route)
      expect(cleaned).toEqual({ path: '/test', element: 'el' })
    })

    it('should handle deeply nested isRoot properties', () => {
      const route: RouteObject & { isRoot?: boolean } = {
        path: '/',
        isRoot: true,
        children: [
          {
            path: '/a',
            isRoot: false,
            children: [{ path: '/a/b', isRoot: true }]
          }
        ]
      }
      const cleaned = cleanIsRoot(route)
      expect(cleaned).not.toHaveProperty('isRoot')
      expect(cleaned.children?.[0]).not.toHaveProperty('isRoot')
      expect(cleaned.children?.[0]?.children?.[0]).not.toHaveProperty('isRoot')
    })
  })

  describe('removeEmptyChildren function', () => {
    it('should remove empty children array', () => {
      const route: RouteObject = { path: '/test', children: [], element: 'el' }
      const result = removeEmptyChildren(route, reactAdapter as FrameworkConfig)
      expect(result).not.toHaveProperty('children')
    })

    it('should remove undefined children property', () => {
      const route: RouteObject = {
        path: '/test',
        children: undefined,
        element: 'el'
      }
      const result = removeEmptyChildren(route, reactAdapter as FrameworkConfig)
      expect(result).not.toHaveProperty('children')
    })

    it('should preserve valid children (React)', () => {
      const route: RouteObject = {
        path: '/parent',
        element: 'Parent',
        children: [{ path: '/child', element: 'Child' }]
      }
      const result = removeEmptyChildren(route, reactAdapter as FrameworkConfig)
      expect(result.children).toBeDefined()
      expect(result.children?.length).toBe(2)
      expect((result.children?.[0] as any).index).toBe(true)
      expect(result.path).toBe('/parent')
    })

    it('should preserve valid children (Vue)', () => {
      const route: RouteObject = {
        path: '/parent',
        component: 'Parent',
        children: [{ path: '/child', component: 'Child' }]
      }
      const result = removeEmptyChildren(route, vueAdapter as FrameworkConfig)
      expect(result.children).toBeDefined()
      expect(result.children?.length).toBe(2)
      expect((result.children?.[0] as any).path).toBe('')
      expect(result.path).toBe('/parent')
    })

    it('should handle type: wrap routes', () => {
      const route: RouteObject = {
        path: '/',
        type: 'wrap',
        children: [{ path: '/child', element: 'Child' }]
      }
      const result = removeEmptyChildren(route, reactAdapter as FrameworkConfig)
      expect(result.type).toBe('wrap')
      expect(result.children).toBeDefined()
      expect(result.children?.length).toBe(1)
    })

    it('should recursively process nested children', () => {
      const route: RouteObject = {
        path: '/a',
        element: 'A',
        children: [
          {
            path: '/a/b',
            children: [],
            element: 'B'
          }
        ]
      }
      const result = removeEmptyChildren(route, reactAdapter as FrameworkConfig)
      expect(result.children).toBeDefined()
      const childB = result.children?.[1]
      expect(childB).not.toHaveProperty('children')
    })
  })

  describe('stripInternalFields function', () => {
    it('should strip groupChain from flat routes', () => {
      const routes: RouteObject[] = [
        { path: '/pricing', element: 'x', groupChain: ['marketing'] }
      ]
      const result = stripInternalFields(routes)
      expect(result[0]).not.toHaveProperty('groupChain')
      expect(result[0].path).toBe('/pricing')
    })

    it('should strip layoutChain / isLayout as well', () => {
      const routes: RouteObject[] = [
        {
          path: '/order',
          element: 'layout',
          isLayout: true,
          layoutChain: [{ dir: '/order', component: 'layout', config: {} }],
          children: [{ path: '', index: true, element: 'x', layoutChain: [] }]
        }
      ]
      const result = stripInternalFields(routes)
      expect(result[0]).not.toHaveProperty('isLayout')
      expect(result[0]).not.toHaveProperty('layoutChain')
      expect(result[0].element).toBe('layout')
      expect(result[0].children?.[0]).not.toHaveProperty('layoutChain')
    })

    it('should strip groupChain recursively from nested children', () => {
      const routes: RouteObject[] = [
        {
          path: '/order',
          children: [
            { path: '', index: true, element: 'a', groupChain: ['detail'] },
            {
              path: 'x',
              children: [{ path: '', index: true, groupChain: ['detail', 'a'] }]
            }
          ]
        }
      ]
      const result = stripInternalFields(routes)
      expect(result[0]).not.toHaveProperty('groupChain')
      expect(result[0].children?.[0]).not.toHaveProperty('groupChain')
      expect(result[0].children?.[1]).not.toHaveProperty('groupChain')
      expect(result[0].children?.[1].children?.[0]).not.toHaveProperty(
        'groupChain'
      )
    })

    it('should preserve other props and not mutate the input', () => {
      const route: RouteObject = {
        path: '/pricing',
        element: 'x',
        groupChain: ['marketing'],
        children: [{ path: 'child', groupChain: ['marketing'] }]
      }
      const routes: RouteObject[] = [route]
      const result = stripInternalFields(routes)

      expect(result[0]).not.toBe(route)
      expect(result[0].element).toBe('x')
      expect(result[0].children?.[0].path).toBe('child')
      // 入参保持不变：预览已消费过 groupChain
      expect(route.groupChain).toEqual(['marketing'])
      expect(route.children?.[0].groupChain).toEqual(['marketing'])
    })
  })

  describe('applyLayouts function', () => {
    const makeBase = (
      components: Record<string, string>,
      configs: Record<string, PageConfigBase>,
      adapter: typeof reactAdapter | typeof vueAdapter = reactAdapter
    ) =>
      createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: adapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

    it('无布局时原样返回（引用不变，保证既有产物逐字节不变）', () => {
      const routes: RouteObject[] = [{ path: '/about', element: 'x' }]
      expect(applyLayouts(routes, reactAdapter as FrameworkConfig)).toBe(routes)
    })

    it('同目录 __layout__ 织成容器，index 页面并入 index 子路由（React）', () => {
      const base = makeBase(
        {
          '/index.ts': 'element(./index)',
          '/order/__layout__.tsx': 'element(./order/__layout__)',
          '/order/index.ts': 'element(./order/index)',
          '/order/detail.tsx': 'element(./order/detail)'
        },
        {
          '/index.config.ts': {},
          '/order/__layout__.config.ts': { title: 'OrderLayout' },
          '/order/index.config.ts': {},
          '/order/detail.config.ts': {}
        }
      )
      const routes = applyLayouts(base, reactAdapter as FrameworkConfig)

      // 布局文件不产出独立路由
      expect(routes.some(r => r.path === '/__layout__')).toBe(false)

      const order = routes.find(r => r.path === '/order')!
      expect(order.isLayout).toBe(true)
      expect(order.element).toBe('element(./order/__layout__)')
      // 布局配置下发到容器（path/type 除外）
      expect(order.title).toBe('OrderLayout')
      // 同目录 index 页面并入容器，不再是独立路由
      expect(order.children).toEqual([
        {
          index: true,
          element: 'element(./order/index)',
          layoutFiles: ['order/__layout__.tsx']
        }
      ])
      // 路由身份字段不下推到 index 子路由
      expect(order.children![0]).not.toHaveProperty('layoutChain')
      expect(order.children![0]).not.toHaveProperty('isRoot')
      // 更深层页面保持独立，交给建树阶段挂到容器下
      expect(routes.find(r => r.path === '/order/detail')!.element).toBe(
        'element(./order/detail)'
      )
    })

    it('同目录 +layout 织成容器（规范名）', () => {
      const base = makeBase(
        {
          '/order/+layout.tsx': 'element(./order/+layout)',
          '/order/index.ts': 'element(./order/index)'
        },
        {
          '/order/+layout.config.ts': { title: 'OrderLayout' },
          '/order/index.config.ts': {}
        }
      )
      const routes = applyLayouts(base, reactAdapter as FrameworkConfig)

      const order = routes.find(r => r.path === '/order')!
      expect(order.isLayout).toBe(true)
      expect(order.element).toBe('element(./order/+layout)')
      expect(order.title).toBe('OrderLayout')
      expect(order.children).toEqual([
        {
          index: true,
          element: 'element(./order/index)',
          layoutFiles: ['order/+layout.tsx']
        }
      ])
    })

    it('Vue 的 index 子路由用空 path 表达（indexKey/indexValue 差异）', () => {
      const base = makeBase(
        {
          '/order/__layout__.vue': 'component(./order/__layout__)',
          // Vue 的 index.vue 在扫描阶段会被归一化成 index.ts（normalizeIndexPath）
          '/order/index.ts': 'component(./order/index)'
        },
        {
          '/order/__layout__.config.ts': {},
          '/order/index.config.ts': {}
        },
        vueAdapter
      )
      const routes = applyLayouts(base, vueAdapter as FrameworkConfig)
      const order = routes.find(r => r.path === '/order')!
      expect(order.component).toBe('component(./order/__layout__)')
      expect(order.children).toEqual([
        {
          path: '',
          component: 'component(./order/index)',
          layoutFiles: ['order/__layout__.vue']
        }
      ])
    })

    it('__layout__ 优先于同目录页面的 type:"wrap"（容器 element 是布局）', () => {
      const base = makeBase(
        {
          '/order/__layout__.tsx': 'element(./order/__layout__)',
          '/order/index.ts': 'element(./order/index)'
        },
        {
          '/order/__layout__.config.ts': {},
          '/order/index.config.ts': { type: 'wrap' }
        }
      )
      const routes = applyLayouts(base, reactAdapter as FrameworkConfig)
      const order = routes.find(r => r.path === '/order')!

      // wrap 页面被布局接管：容器承载布局组件，页面降为 index 子路由
      expect(order.element).toBe('element(./order/__layout__)')
      expect(order.children![0].element).toBe('element(./order/index)')
    })

    it('根布局转成 isRoot 根容器（接替 __root__），404 与普通页面随之嵌入', () => {
      const base = makeBase(
        {
          '/__layout__.tsx': 'element(./__layout__)',
          '/index.ts': 'element(./index)',
          '/about.tsx': 'element(./about)',
          '/404.tsx': 'element(./404)'
        },
        {
          '/__layout__.config.ts': {},
          '/index.config.ts': {},
          '/about.config.ts': {},
          '/404.config.ts': {}
        }
      )
      const formatted = formatRoutes(base, reactAdapter as FrameworkConfig)

      expect(formatted.length).toBe(1)
      const root = formatted[0]
      expect(root.element).toBe('element(./__layout__)')
      const children = root.children!
      expect(children[0].index).toBe(true)
      // 404 嵌进布局（与 __root__ 行为一致）
      expect(children[children.length - 1].path).toBe('/*')
      expect(children[children.length - 1].element).toBe('element(./404)')
      expect(children.some(c => c.path === '/about')).toBe(true)
    })

    it('嵌套布局：外层容器下挂内层容器，各层 element 为各自的布局组件', () => {
      const base = makeBase(
        {
          '/order/__layout__.tsx': 'element(./order/__layout__)',
          '/order/index.ts': 'element(./order/index)',
          '/order/detail/__layout__.tsx': 'element(./order/detail/__layout__)',
          '/order/detail/index.ts': 'element(./order/detail/index)',
          '/order/detail/x.tsx': 'element(./order/detail/x)'
        },
        {
          '/order/__layout__.config.ts': {},
          '/order/index.config.ts': {},
          '/order/detail/__layout__.config.ts': {},
          '/order/detail/index.config.ts': {},
          '/order/detail/x.config.ts': {}
        }
      )
      const formatted = formatRoutes(base, reactAdapter as FrameworkConfig)

      const order = formatted.find(r => r.path === '/order')!
      expect(order.element).toBe('element(./order/__layout__)')
      expect(order.children![0]).toEqual({
        index: true,
        element: 'element(./order/index)',
        layoutFiles: ['order/__layout__.tsx']
      })

      const detail = order.children!.find(c => c.path === 'detail')!
      expect(detail.element).toBe('element(./order/detail/__layout__)')
      expect(detail.children![0]).toEqual({
        index: true,
        element: 'element(./order/detail/index)',
        layoutFiles: ['order/__layout__.tsx', 'order/detail/__layout__.tsx']
      })
    })
  })

  describe('布局校验（+layout / 旧名 __layout__）', () => {
    const build = (
      components: Record<string, string>,
      configs: Record<string, PageConfigBase>,
      keepRoot = false
    ) =>
      createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'src/pages',
        isTs: true,
        keepHome: false,
        keepRoot,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

    /**
     * 布局在收集阶段被收敛成「目录 → 一个容器」，后写覆盖前写会让先写的布局
     * 静默失效。这里用「`__layout__.tsx` 与 `__layout__/index.tsx`」触发 ——
     * index 文件的原始路径就是其所在目录（`/order/__layout__`），
     * 两个文件最终都收敛到 `/order` 这一个布局目录。
     */
    it('同一目录被多个布局占用时报错，并列出全部来源', () => {
      const run = () =>
        build(
          {
            '/order/__layout__.tsx': 'element(./order/__layout__)',
            '/order/__layout__/index.ts': 'element(./order/__layout__/index)'
          },
          {}
        )

      expect(run).toThrow(
        /Multiple layout files resolve to the same directory "\/order"/
      )
      // 报错要能定位到具体文件，否则用户不知道删哪一个
      expect(run).toThrow(/\/order\/__layout__\.tsx/)
      expect(run).toThrow(/\/order\/__layout__\/index\.ts/)
    })

    it('同一目录同时存在 +layout 与旧名 __layout__ 时报错', () => {
      const run = () =>
        build(
          {
            '/order/+layout.tsx': 'element(./order/+layout)',
            '/order/__layout__.tsx': 'element(./order/__layout__)'
          },
          {
            '/order/+layout.config.ts': {},
            '/order/__layout__.config.ts': {}
          }
        )

      expect(run).toThrow(
        /Multiple layout files resolve to the same directory "\/order"/
      )
      // 报错要同时列出两个来源，用户才知道该删哪个
      expect(run).toThrow(/\/order\/\+layout\.tsx/)
      expect(run).toThrow(/\/order\/__layout__\.tsx/)
    })

    it('布局配置里写 type 直接报错（single 与 wrap 都不允许）', () => {
      // 「是不是外壳」由布局文件是否存在决定，配置不再表达这件事；
      // 放行 `type: 'single'` 会让人误以为能把布局变回普通页面
      for (const type of ['single', 'wrap'] as const) {
        expect(() =>
          build(
            {
              '/order/__layout__.tsx': 'element(./order/__layout__)',
              '/order/x.tsx': 'element(./order/x)'
            },
            {
              '/order/__layout__.config.ts': { type },
              '/order/x.config.ts': {}
            }
          )
        ).toThrow(/"type" is not allowed in a layout config file/)
      }
    })

    it('纯分组目录的布局配置用 [currentPath] 报错（无目录名可派生）', () => {
      expect(() =>
        build(
          {
            '/(user)/__layout__.tsx': 'element(./user/__layout__)',
            '/(user)/profile.tsx': 'element(./user/profile)'
          },
          {
            '/(user)/__layout__.config.ts': { path: '[currentPath]/v2' },
            '/(user)/profile.config.ts': {}
          }
        )
      ).toThrow(
        /"\[currentPath\]" cannot be used in a layout config inside a route group/
      )
    })

    it('布局配置里写 asIndex 直接报错，并定位到文件', () => {
      // 布局本身就是外壳，不存在「把自己下推成 index 子路由」这件事
      const run = () =>
        build(
          {
            '/order/__layout__.tsx': 'element(./order/__layout__)',
            '/order/x.tsx': 'element(./order/x)'
          },
          {
            '/order/__layout__.config.ts': { asIndex: true },
            '/order/x.config.ts': {}
          }
        )

      expect(run).toThrow(/"asIndex" is not allowed in a layout config file/)
      expect(run).toThrow(/\/order\/__layout__\.config\.ts/)
    })

    it('wrap 页面与 asIndex 同时出现时报错（两者语义互斥）', () => {
      // wrap 页面自己就是外壳（吞掉 index 层），asIndex 想让页面被下推成 index 子路由
      const run = () =>
        build(
          {
            '/section.tsx': 'element(./section)',
            '/section/child.tsx': 'element(./section/child)'
          },
          {
            '/section.config.ts': { type: 'wrap', asIndex: true },
            '/section/child.config.ts': {}
          }
        )

      expect(run).toThrow(/"asIndex" cannot be combined with "type: 'wrap'"/)
      expect(run).toThrow(/\/section\.config\.ts/)
    })

    it('页面配置里写 path: "" 报错，并把可行出口指向 asIndex', () => {
      // 空串不表达任何意图：页面 path 恒由目录派生，下游只认真值的 replacePath，
      // 写空串此前既不报错也不生效
      const run = () =>
        build(
          { '/about.tsx': 'element(./about)' },
          {
            '/about.config.ts': { path: '' }
          }
        )

      expect(run).toThrow(/"path" cannot be an empty string/)
      expect(run).toThrow(/\/about\.config\.ts/)
      // 报错必须给出可行出口，否则用户只能猜怎么改
      expect(run).toThrow(/asIndex/)
    })

    it('布局配置里写 path: "" 报错（空串不是「显式声明不占段」）', () => {
      // 不占段由分组目录表达；占段目录的容器本就继承目录段，空串两者都不是
      const run = () =>
        build(
          {
            '/order/__layout__.tsx': 'element(./order/__layout__)',
            '/order/x.tsx': 'element(./order/x)'
          },
          {
            '/order/__layout__.config.ts': { path: '' },
            '/order/x.config.ts': {}
          }
        )

      expect(run).toThrow(/"path" cannot be an empty string/)
      expect(run).toThrow(/\/order\/__layout__\.config\.ts/)
    })

    it('占段目录的布局配置仍可用 [currentPath]（有目录名可派生）', () => {
      // 与上一条互为对照：占段目录有派生的 URL 段，改名照旧可用
      const routes = build(
        {
          '/order/__layout__.tsx': 'element(./order/__layout__)',
          '/order/x.tsx': 'element(./order/x)'
        },
        {
          '/order/__layout__.config.ts': { path: '[currentPath]/v2' },
          '/order/x.config.ts': {}
        }
      )

      const formatted = formatRoutes(routes, reactAdapter as FrameworkConfig)
      expect(formatted.find(r => r.path === '/order')?.replacePath).toBe(
        '[currentPath]/v2'
      )
    })

    it('根布局与 __root__ 并存时报错（会产出两个根容器）', () => {
      expect(() =>
        build(
          {
            '/__layout__.tsx': 'element(./__layout__)',
            '/__root__.tsx': 'element(./__root__)'
          },
          { '/__layout__.config.ts': {}, '/__root__.config.ts': {} }
        )
      ).toThrow(/A root layout cannot coexist with "__root__"/)
    })

    it('keepRoot: true 时根布局与 __root__ 不冲突（__root__ 降级为普通路由）', () => {
      // keepRoot 的语义就是「不要把 __root__ 当根容器」，此时它只是 /__root__ 普通页面，
      // 根容器由 __layout__ 提供
      const routes = build(
        {
          '/__layout__.tsx': 'element(./__layout__)',
          '/__root__.tsx': 'element(./__root__)',
          '/index.ts': 'element(./index)'
        },
        {
          '/__layout__.config.ts': {},
          '/__root__.config.ts': {},
          '/index.config.ts': {}
        },
        true
      )

      const formatted = formatRoutes(routes, reactAdapter as FrameworkConfig)
      expect(formatted).toHaveLength(1)
      expect(formatted[0].element).toBe('element(./__layout__)')
      expect(formatted[0].children!.some(c => c.path === '/__root__')).toBe(
        true
      )
    })
  })

  describe('分组目录布局（不占段容器）', () => {
    const build = (
      components: Record<string, string>,
      configs: Record<string, PageConfigBase>,
      adapter: typeof reactAdapter | typeof vueAdapter = reactAdapter
    ) =>
      createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: adapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

    /** 走完整管道并剥掉内部元数据，得到「下发模板」的最终产物 */
    const normalize = (
      components: Record<string, string>,
      configs: Record<string, PageConfigBase>,
      adapter: typeof reactAdapter | typeof vueAdapter = reactAdapter
    ) =>
      stripInternalFields(
        replacePaths(
          formatRoutes(
            build(components, configs, adapter),
            adapter as FrameworkConfig
          )
        )
      )

    it('整棵路由树无分组布局时原样返回（引用不变）', () => {
      const routes: RouteObject[] = [{ path: '/about', element: 'x' }]
      expect(wrapGroupLayouts(routes, reactAdapter as FrameworkConfig)).toBe(
        routes
      )
      // 只有占段布局（有 path 前缀）也不该走归拢分支
      const segmented: RouteObject[] = [
        {
          path: '/order',
          element: 'Layout',
          isLayout: true,
          layoutChain: [{ dir: '/order', component: 'L', config: {} }],
          children: []
        }
      ]
      expect(wrapGroupLayouts(segmented, reactAdapter as FrameworkConfig)).toBe(
        segmented
      )
    })

    it('React：分组布局产出「无 path 的 pathless layout route」', () => {
      const normalized = normalize(
        {
          '/(marketing)/__layout__.tsx': 'element(./marketing/__layout__)',
          '/(marketing)/pricing.tsx': 'element(./marketing/pricing)'
        },
        {
          '/(marketing)/__layout__.config.ts': {},
          '/(marketing)/pricing.config.ts': {}
        }
      )

      expect(normalized).toHaveLength(1)
      const container = normalized[0]
      // 不占段：React 不给 path
      expect(container.path).toBeUndefined()
      expect(container.element).toBe('element(./marketing/__layout__)')
      // 内部元数据已剥离
      expect(container.isLayout).toBeUndefined()
      expect(container.groupChain).toBeUndefined()

      // 子路由 path 相对化；叶子成员直接挂在成员节点自身（不再套 index 外壳）
      const pricing = container.children!.find(c => c.path === 'pricing')!
      expect(pricing.element).toBe('element(./marketing/pricing)')
      expect(pricing.children).toBeUndefined()
    })

    it('Vue：分组布局报错（空 path 容器会抢占 "/"，且无处可挂）', () => {
      // vue-router 要求每条记录都有 path，不占段容器只能写空串；但顶层的空串会被
      // 归一化成 "/" 并压过首页路由 —— 访问 "/" 只剩壳组件、没有默认子路由，直接白屏。
      // 分组路径里一旦出现真实目录段就不再是不占段布局，容器必然落在顶层、没有父路由
      // 可挂，因此 Vue 侧的分组布局无法表达。React Router 的 pathless layout 没这问题
      const run = () =>
        normalize(
          {
            '/(marketing)/__layout__.vue': 'component(./marketing/__layout__)',
            '/(marketing)/pricing.vue': 'component(./marketing/pricing)'
          },
          {
            '/(marketing)/__layout__.config.ts': {},
            '/(marketing)/pricing.config.ts': {}
          },
          vueAdapter
        )

      expect(run).toThrow(/is not supported for Vue/)
      expect(run).toThrow(/\(marketing\)/)
    })

    it('分组目录布局配置写 path: "" 报错（无段是默认行为，不是配置能声明的事）', () => {
      // 分组目录的容器默认就不占段，写 path: "" 看似与产物形状一致，但它仍是误写：
      // 给容器加 URL 段的正规入口是同一个字段的字面量，空串会把它顶掉
      const run = () =>
        build(
          {
            '/(marketing)/__layout__.tsx': 'element(./marketing/__layout__)',
            '/(marketing)/pricing.tsx': 'element(./marketing/pricing)'
          },
          {
            '/(marketing)/__layout__.config.ts': { path: '' },
            '/(marketing)/pricing.config.ts': {}
          }
        )

      expect(run).toThrow(/"path" cannot be an empty string/)
      expect(run).toThrow(/\(marketing\)\/__layout__\.config\.ts/)
    })

    it('Vue：布局配置写 path: "" 同样报错（产物里的空 path 由 adapter 生成）', () => {
      // vue-router 的 `path: ''` 是原生写法，最容易被当成配置入口 —— 校验必须与框架无关
      const run = () =>
        build(
          {
            '/(marketing)/__layout__.vue': 'component(./marketing/__layout__)',
            '/(marketing)/pricing.vue': 'component(./marketing/pricing)'
          },
          {
            '/(marketing)/__layout__.config.ts': { path: '' },
            '/(marketing)/pricing.config.ts': {}
          },
          vueAdapter
        )

      expect(run).toThrow(/"path" cannot be an empty string/)
      expect(run).toThrow(/\/\(marketing\)\/__layout__\.config\.ts/)
    })

    it('嵌套分组：容器套容器，各层 element 为各自的布局组件', () => {
      const normalized = normalize(
        {
          '/(marketing)/__layout__.tsx': 'element(./marketing/__layout__)',
          '/(marketing)/pricing.tsx': 'element(./marketing/pricing)',
          '/(marketing)/(legal)/__layout__.tsx':
            'element(./marketing/legal/__layout__)',
          '/(marketing)/(legal)/terms.tsx': 'element(./marketing/legal/terms)'
        },
        {
          '/(marketing)/__layout__.config.ts': {},
          '/(marketing)/pricing.config.ts': {},
          '/(marketing)/(legal)/__layout__.config.ts': {},
          '/(marketing)/(legal)/terms.config.ts': {}
        }
      )

      expect(normalized).toHaveLength(1)
      const outer = normalized[0]
      expect(outer.element).toBe('element(./marketing/__layout__)')
      expect(outer.path).toBeUndefined()

      const inner = outer.children!.find(
        c => c.element === 'element(./marketing/legal/__layout__)'
      )!
      expect(inner).toBeDefined()
      expect(inner.path).toBeUndefined()
      expect(inner.children!.find(c => c.path === 'terms')).toBeDefined()
      // 外层分组的直接页面仍挂在最外层容器下
      expect(outer.children!.find(c => c.path === 'pricing')).toBeDefined()
    })

    it('深层页面保留完整相对路径（不丢中间段）', () => {
      const normalized = normalize(
        {
          '/(marketing)/__layout__.tsx': 'element(./marketing/__layout__)',
          '/(marketing)/order/list.tsx': 'element(./marketing/order/list)'
        },
        {
          '/(marketing)/__layout__.config.ts': {},
          '/(marketing)/order/list.config.ts': {}
        }
      )

      // `(marketing)/order/list` 在不占段容器里必须是 `order/list`，
      // 只取末段会丢一层、URL 变成 /list
      expect(normalized[0].children!.map(c => c.path)).toContain('order/list')
    })

    /**
     * 分组布局用配置里的 `path` 显式指定 URL 段，效果应等价于「占段目录布局」。
     * 这是 roadmap 里承诺的逃生口，两者归一化后必须逐字段一致。
     */
    it('(group) + path 与占段 group 的产物一致', () => {
      const groupVersion = normalize(
        {
          '/(group)/__layout__.tsx': 'element(./group/__layout__)',
          '/(group)/pricing.tsx': 'element(./group/pricing)'
        },
        {
          '/(group)/__layout__.config.ts': { path: '/group' },
          '/(group)/pricing.config.ts': {}
        }
      )
      const segmentVersion = normalize(
        {
          '/group/__layout__.tsx': 'element(./group/__layout__)',
          '/group/pricing.tsx': 'element(./group/pricing)'
        },
        {
          '/group/__layout__.config.ts': {},
          '/group/pricing.config.ts': {}
        }
      )

      expect(groupVersion).toEqual(segmentVersion)
    })

    it('分组布局配置的 path 改写作用在容器节点（子路由随之跟随）', () => {
      const normalized = normalize(
        {
          '/(marketing)/__layout__.tsx': 'element(./marketing/__layout__)',
          '/(marketing)/pricing.tsx': 'element(./marketing/pricing)'
        },
        {
          '/(marketing)/__layout__.config.ts': { path: '/promo' },
          '/(marketing)/pricing.config.ts': {}
        }
      )

      expect(normalized[0].path).toBe('/promo')
      expect(
        normalized[0].children!.find(c => c.path === 'pricing')
      ).toBeDefined()
    })
  })

  describe('buildRouteTree function', () => {
    it('should build a simple route tree', () => {
      const routes: RouteObject[] = [
        { path: '/' },
        { path: '/about' },
        { path: '/about/contact' }
      ]
      const tree = buildRouteTree(routes, reactAdapter as FrameworkConfig)
      expect(tree.length).toBeGreaterThan(0)
      expect(tree.find(r => r.path === '/')).toBeDefined()
    })

    it('should handle empty input', () => {
      const tree = buildRouteTree([], reactAdapter as FrameworkConfig)
      expect(tree).toEqual([])
    })

    it('should handle single route', () => {
      const routes: RouteObject[] = [{ path: '/only', element: 'el' }]
      const tree = buildRouteTree(routes, reactAdapter as FrameworkConfig)
      expect(tree.length).toBe(1)
      expect(tree[0].path).toBe('/only')
    })

    it('should build nested tree from flat routes', () => {
      const routes: RouteObject[] = [
        { path: '/', element: 'Home' },
        { path: '/user', element: 'User' },
        { path: '/user/detail', element: 'Detail' },
        { path: '/user/settings', element: 'Settings' }
      ]
      const tree = buildRouteTree(routes, reactAdapter as FrameworkConfig)
      const userRoute = tree.find(r => r.path === '/user')
      expect(userRoute).toBeDefined()
      expect(userRoute?.children).toBeDefined()
      expect(userRoute?.children?.length).toBeGreaterThan(0)
    })

    it('should handle Vue adapter (path: "" for index)', () => {
      const routes: RouteObject[] = [
        { path: '/', component: 'Home' },
        { path: '/about', component: 'About' }
      ]
      const tree = buildRouteTree(routes, vueAdapter as FrameworkConfig)
      expect(tree.length).toBeGreaterThan(0)
    })
  })

  describe('布局路径工具（规范名 `+layout`，旧名 `__layout__`）', () => {
    it('isLayoutFileName 同时识别 +layout 与旧名 __layout__', () => {
      expect(isLayoutFileName('+layout.tsx')).toBe(true)
      expect(isLayoutFileName('+layout.config.ts')).toBe(true)
      expect(isLayoutFileName('+layout.vue')).toBe(true)
      expect(isLayoutFileName('__layout__.tsx')).toBe(true)
      expect(isLayoutFileName('__layout__.config.ts')).toBe(true)
      expect(isLayoutFileName('__layout__.vue')).toBe(true)
      expect(isLayoutFileName('my.+layout.tsx')).toBe(false)
      expect(isLayoutFileName('my.__layout__.tsx')).toBe(false)
      expect(isLayoutFileName('layout.tsx')).toBe(false)
    })

    it('isLegacyLayoutFileName 只认旧名 `__layout__`', () => {
      expect(isLegacyLayoutFileName('__layout__.tsx')).toBe(true)
      expect(isLegacyLayoutFileName('__layout__.config.ts')).toBe(true)
      expect(isLegacyLayoutFileName('+layout.tsx')).toBe(false)
      expect(isLegacyLayoutFileName('my.__layout__.tsx')).toBe(false)
    })

    it('isLayoutPath 只看最后一段', () => {
      expect(isLayoutPath('/+layout')).toBe(true)
      expect(isLayoutPath('/order/(detail)/+layout')).toBe(true)
      expect(isLayoutPath('/__layout__')).toBe(true)
      expect(isLayoutPath('/order/(detail)/__layout__')).toBe(true)
      expect(isLayoutPath('/order/+layout/x')).toBe(false)
      expect(isLayoutPath('/')).toBe(false)
    })

    it('getLayoutDir 去掉末尾布局段，保留分组段', () => {
      expect(getLayoutDir('/+layout')).toBe('')
      expect(getLayoutDir('/order/+layout')).toBe('/order')
      expect(getLayoutDir('/(marketing)/+layout')).toBe('/(marketing)')
      expect(getLayoutDir('/__layout__')).toBe('')
      expect(getLayoutDir('/order/__layout__')).toBe('/order')
      expect(getLayoutDir('/(marketing)/__layout__')).toBe('/(marketing)')
    })

    it('getAncestorDirs 由外到内，含根与目录自身', () => {
      expect(getAncestorDirs('')).toEqual([''])
      expect(getAncestorDirs('/')).toEqual([''])
      expect(getAncestorDirs('/order/(detail)')).toEqual([
        '',
        '/order',
        '/order/(detail)'
      ])
    })

    it('getRawDirFromConfig 返回文件所在目录（index 与非 index 一致）', () => {
      expect(getRawDirFromConfig('/order/x.config.ts', '/pages')).toBe('/order')
      expect(getRawDirFromConfig('/order/index.config.ts', '/pages')).toBe(
        '/order'
      )
      expect(getRawDirFromConfig('/index.config.ts', '/pages')).toBe('')
    })
  })

  describe('createBaseRoutes function', () => {
    it('should create base routes from component and config files', () => {
      const components = {
        '/index.ts': 'element(./index)'
      }
      const configs: Record<string, PageConfigBase> = {
        '/index.config.ts': {}
      }

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(routes).toBeInstanceOf(Array)
      expect(routes.length).toBeGreaterThan(0)
      expect(routes[0].path).toBeDefined()
    })

    it('should return empty array when no components match', () => {
      const components: Record<string, string> = {}
      const configs: Record<string, PageConfigBase> = {}

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(routes).toEqual([])
    })

    it('should handle multiple components', () => {
      const components = {
        '/index.ts': 'element(./index)',
        '/about.tsx': 'element(./about)',
        '/user/index.ts': 'element(./user/index)'
      }
      const configs: Record<string, PageConfigBase> = {
        '/index.config.ts': {},
        '/about.config.ts': {},
        '/user/index.config.ts': {}
      }

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(routes.length).toBe(3)
      routes.forEach(r => {
        expect(r.path).toBeDefined()
        expect(typeof r.path).toBe('string')
      })
    })

    it('布局文件不产出路由，逐层挂到同目录及更深目录的路由 layoutChain 上', () => {
      const components = {
        '/__layout__.tsx': 'element(./__layout__)',
        '/index.ts': 'element(./index)',
        '/order/__layout__.tsx': 'element(./order/__layout__)',
        '/order/index.ts': 'element(./order/index)',
        '/order/detail/index.ts': 'element(./order/detail/index)'
      }
      const configs: Record<string, PageConfigBase> = {
        '/__layout__.config.ts': {},
        '/index.config.ts': {},
        '/order/__layout__.config.ts': { title: 'OrderLayout' },
        '/order/index.config.ts': {},
        '/order/detail/index.config.ts': {}
      }

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      // 两条 `__layout__` 一条都不占路由
      expect(routes.map(r => r.path)).toEqual(['/', '/order', '/order/detail'])

      const home = routes.find(r => r.path === '/')!
      expect(home.layoutChain?.map(l => l.dir)).toEqual([''])

      // 根布局排首位，其后是目录自身布局；布局配置原样带到描述里
      const order = routes.find(r => r.path === '/order')!
      expect(order.layoutChain?.map(l => l.dir)).toEqual(['', '/order'])
      expect(order.layoutChain?.[1].component).toBe(
        'element(./order/__layout__)'
      )
      expect(order.layoutChain?.[1].config).toEqual({ title: 'OrderLayout' })

      // 更深目录继承外层全部布局（由外到内），自身无布局时不追加
      const detail = routes.find(r => r.path === '/order/detail')!
      expect(detail.layoutChain?.map(l => l.dir)).toEqual(['', '/order'])
    })

    it('分组目录里的布局按物理目录归属，并与 groupChain 并存', () => {
      const components = {
        '/(marketing)/__layout__.tsx': 'element(./(marketing)/__layout__)',
        '/(marketing)/pricing.tsx': 'element(./(marketing)/pricing)',
        '/about.tsx': 'element(./about)'
      }
      const configs: Record<string, PageConfigBase> = {
        '/(marketing)/__layout__.config.ts': {},
        '/(marketing)/pricing.config.ts': {},
        '/about.config.ts': {}
      }

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      // 分组段剥掉后路径是 /pricing，但布局仍按物理目录 /(marketing) 归属
      const pricing = routes.find(r => r.path === '/pricing')!
      expect(pricing.groupChain).toEqual(['marketing'])
      expect(pricing.layoutChain?.map(l => l.dir)).toEqual(['/(marketing)'])

      // 分组外的页面既没有 groupChain，也拿不到分组布局
      const about = routes.find(r => r.path === '/about')!
      expect(about.groupChain).toBeUndefined()
      expect(about.layoutChain).toBeUndefined()
    })

    it('should handle custom config path override (end-to-end pipeline)', () => {
      const components = {
        '/about.tsx': 'element(./about)'
      }
      const configs: Record<string, PageConfigBase> = {
        '/about.config.ts': { path: '/custom-about', title: 'About' }
      }

      const baseRoutes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(baseRoutes.length).toBe(1)
      expect(baseRoutes[0].path).toBe('/about')
      expect((baseRoutes[0] as any).replacePath).toBe('/custom-about')
      expect((baseRoutes[0] as any).title).toBe('About')

      const formatted = formatRoutes(
        baseRoutes,
        reactAdapter as FrameworkConfig
      )

      expect(formatted.length).toBe(1)
      expect(formatted[0].path).toBe('/about')
      expect((formatted[0] as any).replacePath).toBe('/custom-about')
      // 叶子页面：页面配置（element/title）留在节点自身，不再拆 index 子路由
      expect(formatted[0].children).toBeUndefined()
      expect((formatted[0] as any).element).toBe('element(./about)')
      expect((formatted[0] as any).title).toBe('About')

      const finalRoutes = replacePaths(formatted)

      expect(finalRoutes.length).toBe(1)
      expect(finalRoutes[0].path).toBe('/custom-about')
      expect(finalRoutes[0]).not.toHaveProperty('replacePath')
      expect(finalRoutes[0].children).toBeUndefined()
      expect((finalRoutes[0] as any).title).toBe('About')
    })

    it('should handle dynamic route parameters (brackets -> colon)', () => {
      const components = {
        '/user/[id].tsx': 'element(./user/[id])'
      }
      const configs: Record<string, PageConfigBase> = {}

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(routes.length).toBe(1)
      expect(routes[0].path).toBe('/user/:id')
    })

    it('should handle keepHome flag (preserve /home path)', () => {
      const components = {
        '/home.tsx': 'element(./home)'
      }
      const configs: Record<string, PageConfigBase> = {}

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: true,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(routes.length).toBe(1)
      expect(routes[0].path).toBe('/home')
    })

    it('should replace /home with / when keepHome=false', () => {
      const components = {
        '/home.tsx': 'element(./home)'
      }
      const configs: Record<string, PageConfigBase> = {}

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(routes.length).toBe(1)
      expect(routes[0].path).toBe('/')
    })

    it('should handle 404 page (React)', () => {
      const components = {
        '/404.tsx': 'element(./404)'
      }
      const configs: Record<string, PageConfigBase> = {}

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(routes.length).toBe(1)
      expect(routes[0].path).toBe('/*')
    })

    it('should handle 404 page (Vue)', () => {
      const components = {
        '/404.vue': 'component(./404)'
      }
      const configs: Record<string, PageConfigBase> = {}

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: vueAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(routes.length).toBe(1)
      expect(routes[0].path).toBe('/:pathMatch(.*)*')
    })

    it('should handle JS variant (isTs=false)', () => {
      const components = {
        '/index.js': 'element(./index)'
      }
      const configs: Record<string, PageConfigBase> = {
        '/index.config.js': {}
      }

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: false,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{js,jsx}'
      })

      expect(routes.length).toBe(1)
      expect(routes[0].path).toBe('/')
    })

    it('should handle __root__ special route (keepRoot=false)', () => {
      const components = {
        '/__root__.tsx': 'element(./__root__)'
      }
      const configs: Record<string, PageConfigBase> = {}

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(routes.length).toBe(1)
      expect(routes[0].path).toBe('/')
      expect((routes[0] as any).isRoot).toBe(true)
    })

    it('should handle __root__ special route (keepRoot=true)', () => {
      const components = {
        '/__root__.tsx': 'element(./__root__)'
      }
      const configs: Record<string, PageConfigBase> = {}

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: true,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(routes.length).toBe(1)
      expect(routes[0].path).toBe('/__root__')
      expect((routes[0] as any).isRoot).toBe(false)
    })

    it('should handle checkComponentExists filter (skip unmatched components)', () => {
      const components = {
        '/about.vue': 'component(./about)'
      }
      const configs: Record<string, PageConfigBase> = {
        '/nonexistent.config.ts': {}
      }

      const routes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: vueAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      expect(Array.isArray(routes)).toBe(true)
    })
  })

  describe('formatRoutes function', () => {
    it('should format flat routes correctly', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/', element: 'test-element' },
        { path: '/about', element: 'about-element' }
      ]

      const formatted = formatRoutes(
        baseRoutes,
        reactAdapter as FrameworkConfig
      )

      expect(formatted).toBeInstanceOf(Array)
      expect(formatted.length).toBeGreaterThan(0)
    })

    it('should handle empty input', () => {
      const formatted = formatRoutes([], reactAdapter as FrameworkConfig)
      expect(formatted).toEqual([])
    })

    /**
     * 可达路径的产物固化：`__root__` + `404` 同时存在时，404 必须落在 root 的 children 里。
     * `handleRootRoute` 里曾并存一个 `else if (notFoundRoute)` 分支，把 404 单独顶成顶层路由；
     * 但它的前置条件是「没有 rootRoute」，而 `formatRoutes` 只在存在 isRoot 路由时才调用本函数，
     * 届时 rootRoute 必被赋值 —— 该分支不可达，已删除。本用例把「404 只作为子路由出现」钉死。
     */
    it('把 404 放在 __root__ 的 children 内（而不是顶层）', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/__root__', element: 'RootLayout', isRoot: true },
        { path: '/', element: 'Home' },
        { path: reactAdapter.notFoundPath, element: 'NotFound' }
      ]

      const formatted = formatRoutes(
        baseRoutes,
        reactAdapter as FrameworkConfig
      )

      expect(formatted).toHaveLength(1)
      const children = (formatted[0].children ?? []) as RouteObject[]
      expect(children).toHaveLength(2)
      expect(children[children.length - 1].element).toBe('NotFound')
    })

    it('should handle single route', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/only', element: 'el' }
      ]
      const formatted = formatRoutes(
        baseRoutes,
        reactAdapter as FrameworkConfig
      )
      expect(formatted.length).toBe(1)
      expect(formatted[0].path).toBe('/only')
    })

    it('should handle nested routes with parent-child relationship', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/', element: 'Home' },
        { path: '/user', element: 'UserList' },
        { path: '/user/detail', element: 'UserDetail' }
      ]
      const formatted = formatRoutes(
        baseRoutes,
        reactAdapter as FrameworkConfig
      )
      expect(formatted.length).toBeGreaterThan(0)
    })

    it('should handle root route (isRoot=true)', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/', element: 'Root', isRoot: true },
        { path: '/about', element: 'About' }
      ]
      const formatted = formatRoutes(
        baseRoutes,
        reactAdapter as FrameworkConfig
      )
      expect(formatted.length).toBeGreaterThan(0)
      const root = formatted.find(
        r => (r as any).path === '/' && !('isRoot' in r)
      )
      expect(root).toBeDefined()
    })

    it('should nest 404 route inside root route children (React)', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/', element: 'Root', isRoot: true },
        { path: '/', element: 'Home' },
        { path: '/about', element: 'About' },
        { path: '/*', element: 'NotFound' }
      ]
      const formatted = formatRoutes(
        baseRoutes,
        reactAdapter as FrameworkConfig
      )

      expect(formatted.length).toBe(1)
      expect(formatted[0].element).toBe('Root')
      const children = formatted[0].children!
      const notFound = children.find(child => child.path === '/*')
      expect(notFound).toBeDefined()
      expect(notFound!.element).toBe('NotFound')
      expect(children[children.length - 1].path).toBe('/*')
      expect(children[0].index).toBe(true)
    })

    it('should nest 404 route inside root route children without home (React)', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/', element: 'Root', isRoot: true },
        { path: '/*', element: 'NotFound' }
      ]
      const formatted = formatRoutes(
        baseRoutes,
        reactAdapter as FrameworkConfig
      )

      expect(formatted.length).toBe(1)
      const children = formatted[0].children!
      expect(children.some(child => child.path === '/*')).toBe(true)
    })

    it('should nest 404 route inside root route children (Vue)', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/', component: 'Root', isRoot: true },
        { path: '/', component: 'Home' },
        { path: '/about', component: 'About' },
        { path: '/:pathMatch(.*)*', component: 'NotFound' }
      ]
      const formatted = formatRoutes(baseRoutes, vueAdapter as FrameworkConfig)

      expect(formatted.length).toBe(1)
      expect(formatted[0].component).toBe('Root')
      const children = formatted[0].children!
      const notFound = children.find(child => child.path === '/:pathMatch(.*)*')
      expect(notFound).toBeDefined()
      expect(notFound!.component).toBe('NotFound')
      expect(children[0].path).toBe('')
      expect(children[0].component).toBe('Home')
    })

    it('should keep 404 route at top level when no root route exists', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/', element: 'Home' },
        { path: '/*', element: 'NotFound' }
      ]
      const formatted = formatRoutes(
        baseRoutes,
        reactAdapter as FrameworkConfig
      )

      const notFound = formatted.find(route => route.path === '/*')
      expect(notFound).toBeDefined()
    })

    it('should work with Vue adapter', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/', component: 'Home' },
        { path: '/about', component: 'About' }
      ]
      const formatted = formatRoutes(baseRoutes, vueAdapter as FrameworkConfig)
      expect(formatted.length).toBeGreaterThan(0)
    })

    it('should integrate with createBaseRoutes output', () => {
      const components = {
        '/index.tsx': 'element(./index)',
        '/about.tsx': 'element(./about)'
      }
      const configs: Record<string, PageConfigBase> = {}

      const baseRoutes = createBaseRoutes({
        pagesComponent: components,
        pagesConfig: configs,
        pagesDir: 'pages',
        isTs: true,
        keepHome: false,
        keepRoot: false,
        config: reactAdapter as FrameworkConfig,
        configPattern: '**/*.config.{ts,tsx,js,jsx}'
      })

      const formatted = formatRoutes(
        baseRoutes,
        reactAdapter as FrameworkConfig
      )
      expect(formatted).toBeInstanceOf(Array)
      expect(formatted.length).toBeGreaterThan(0)
    })

    it('重复路径报错带上冲突的 path 与来源组件', () => {
      // pages/index.tsx 与 pages/home.tsx 都会被归一化成 '/'，
      // 报错里若只有一句「不允许重复路径」，用户根本猜不到是哪两个文件撞了
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/', element: 'element(src/pages/index.tsx)' },
        { path: '/', element: 'element(src/pages/home.tsx)' }
      ]

      expect(() =>
        formatRoutes(baseRoutes, reactAdapter as FrameworkConfig)
      ).toThrow(
        /duplicate paths in a route: "\/" is used by 2 routes \(element\(src\/pages\/index\.tsx\), element\(src\/pages\/home\.tsx\)\)/
      )
    })

    it('路径唯一时不报错', () => {
      const baseRoutes: (RouteObject & { isRoot?: boolean })[] = [
        { path: '/', element: 'element(src/pages/index.tsx)' },
        { path: '/about', element: 'element(src/pages/about.tsx)' }
      ]

      expect(() =>
        formatRoutes(baseRoutes, reactAdapter as FrameworkConfig)
      ).not.toThrow()
    })
  })

  describe('路由产物形态（按需拆分 index 外壳）', () => {
    /** 走完整管道并剥掉内部元数据，得到「下发模板」的最终产物 */
    const normalize = (
      components: Record<string, string>,
      configs: Record<string, PageConfigBase>,
      adapter: typeof reactAdapter | typeof vueAdapter = reactAdapter
    ) =>
      stripInternalFields(
        replacePaths(
          formatRoutes(
            createBaseRoutes({
              pagesComponent: components,
              pagesConfig: configs,
              pagesDir: 'pages',
              isTs: true,
              keepHome: false,
              keepRoot: false,
              config: adapter as FrameworkConfig,
              configPattern: '**/*.config.{ts,tsx,js,jsx}'
            }),
            adapter as FrameworkConfig
          )
        )
      )

    /**
     * 只跑到建树：断言点必须落在 `processSingleRoute` 的产物上。
     * `isLayout` / `type` 在下发模板前会被剥掉（见 stripInternalFields / cleanIsRoot），
     * 跑到最终产物就无法区分「该拆而没拆」与「本就是豁免形状」。
     */
    const buildTree = (
      components: Record<string, string>,
      configs: Record<string, PageConfigBase>,
      adapter: typeof reactAdapter | typeof vueAdapter
    ) =>
      buildRouteTree(
        applyLayouts(
          createBaseRoutes({
            pagesComponent: components,
            pagesConfig: configs,
            pagesDir: 'pages',
            isTs: true,
            keepHome: false,
            keepRoot: false,
            config: adapter as FrameworkConfig,
            configPattern: '**/*.config.{ts,tsx,js,jsx}'
          }),
          adapter as FrameworkConfig
        ),
        adapter as FrameworkConfig
      )

    it('React：叶子页面直接挂在节点自身，不再套 index 子路由', () => {
      const normalized = normalize(
        {
          '/user/index.ts': 'element(./user/index)',
          '/about.tsx': 'element(./about)'
        },
        {
          '/user/index.config.ts': {},
          '/about.config.ts': { title: 'About' }
        }
      )

      // `/user`（5 字符）比 `/about`（6 字符）短，建树按路径长度升序 → 先输出
      expect(normalized).toEqual([
        { path: '/user', element: 'element(./user/index)' },
        { path: '/about', element: 'element(./about)', title: 'About' }
      ])
    })

    it('Vue：叶子页面同理（只差 componentKey 与 index 的写法）', () => {
      const normalized = normalize(
        {
          '/user/index.ts': 'component(./user/index)',
          '/about.vue': 'component(./about)'
        },
        {
          '/user/index.config.ts': {},
          '/about.config.ts': { title: 'About' }
        },
        vueAdapter
      )

      expect(normalized).toEqual([
        { path: '/user', component: 'component(./user/index)' },
        { path: '/about', component: 'component(./about)', title: 'About' }
      ])
    })

    it('React：确有真子节点时才拆 —— 页面配置下推到 index 子路由', () => {
      const normalized = normalize(
        {
          '/order/index.ts': 'element(./order/index)',
          '/order/detail.tsx': 'element(./order/detail)'
        },
        {
          '/order/index.config.ts': { title: 'OrderIndex' },
          '/order/detail.config.ts': {}
        }
      )

      expect(normalized).toEqual([
        {
          path: '/order',
          children: [
            {
              index: true,
              element: 'element(./order/index)',
              title: 'OrderIndex'
            },
            { path: 'detail', element: 'element(./order/detail)' }
          ]
        }
      ])
    })

    it('Vue：同上，index 子路由用空 path 表达（无 index 标记）', () => {
      const normalized = normalize(
        {
          '/order/index.ts': 'component(./order/index)',
          '/order/detail.vue': 'component(./order/detail)'
        },
        {
          '/order/index.config.ts': { title: 'OrderIndex' },
          '/order/detail.config.ts': {}
        },
        vueAdapter
      )

      expect(normalized).toEqual([
        {
          path: '/order',
          children: [
            {
              path: '',
              component: 'component(./order/index)',
              title: 'OrderIndex'
            },
            { path: 'detail', component: 'component(./order/detail)' }
          ]
        }
      ])
    })

    it('React：asIndex 让叶子页面下推为 index 子路由（index 子路由无 path 字段）', () => {
      const normalized = normalize(
        { '/about.tsx': 'element(./about)' },
        { '/about.config.ts': { asIndex: true, title: 'About' } }
      )

      expect(normalized).toEqual([
        {
          path: '/about',
          children: [
            { index: true, element: 'element(./about)', title: 'About' }
          ]
        }
      ])
    })

    it('Vue：asIndex 同上，index 子路由用空 path 表达（无 index 标记）', () => {
      const normalized = normalize(
        { '/about.vue': 'component(./about)' },
        { '/about.config.ts': { asIndex: true, title: 'About' } },
        vueAdapter
      )

      expect(normalized).toEqual([
        {
          path: '/about',
          children: [
            { path: '', component: 'component(./about)', title: 'About' }
          ]
        }
      ])
    })

    it('asIndex 对「本就有真子节点」的页面不改变结果，且不漏进产物', () => {
      const components = {
        '/order/index.ts': 'element(./order/index)',
        '/order/detail.tsx': 'element(./order/detail)'
      }
      const withoutFlag = normalize(components, {
        '/order/index.config.ts': { title: 'OrderIndex' },
        '/order/detail.config.ts': {}
      })
      const withFlag = normalize(components, {
        '/order/index.config.ts': { title: 'OrderIndex', asIndex: true },
        '/order/detail.config.ts': {}
      })

      // 该拆的照旧拆：加不加 asIndex 产物逐字节相同
      expect(withFlag).toEqual(withoutFlag)
      // asIndex 是配置指令，必须像 groupChain/layoutChain 一样被剔除
      expect(JSON.stringify(withFlag)).not.toContain('asIndex')
    })

    it('asIndex 用于不占段分组目录的成员：仍拆 index 子路由，成员 path 相对化', () => {
      const normalized = normalize(
        {
          '/(marketing)/__layout__.tsx': 'element(./marketing/__layout__)',
          '/(marketing)/pricing.tsx': 'element(./marketing/pricing)'
        },
        {
          '/(marketing)/__layout__.config.ts': {},
          '/(marketing)/pricing.config.ts': { asIndex: true }
        }
      )

      expect(normalized).toEqual([
        {
          element: 'element(./marketing/__layout__)',
          children: [
            {
              path: 'pricing',
              children: [
                { index: true, element: 'element(./marketing/pricing)' }
              ]
            }
          ]
        }
      ])
    })

    /**
     * 不变式：带组件字段、有非空 children 的节点，除三类豁免外必须含 index 子节点
     * @description 「按需拆分」把这条约束从「由构造保证」降级成了约定 —— 一旦漏拆，
     *              页面会被当布局渲染在子路由前缀上（Vue 侧还需要页面自带 `<router-view/>`），
     *              而且**不会报错**。故钉在 `processSingleRoute` 的产物上跨夹具校验。
     *              三类豁免：
     *              - 布局容器（`isLayout`）：外壳本身就是布局组件；
     *              - `type: 'wrap'` 页面：显式声明自己是外壳；
     *              - `isRoot` 根容器：本质是根布局，`handleRootRoute` 随后以 home 页补 index 层。
     */
    const findMissingIndexShell = (
      routes: RouteObject[],
      config: FrameworkConfig
    ): string[] => {
      const offenders: string[] = []

      const walk = (nodes: RouteObject[]): void => {
        for (const node of nodes) {
          if (
            node[config.componentKey] &&
            node.children?.length &&
            !node.isLayout &&
            node.type !== 'wrap' &&
            !node.isRoot &&
            !node.children.some(c => c[config.indexKey] === config.indexValue)
          ) {
            offenders.push(node.path ?? '(no path)')
          }
          if (node.children?.length) walk(node.children)
        }
      }

      walk(routes)
      return offenders
    }

    const reactFixtures: [
      string,
      Record<string, string>,
      Record<string, PageConfigBase>
    ][] = [
      [
        '普通 / 动态 / index 叶子',
        {
          '/about.tsx': 'element(./about)',
          '/user/[id].tsx': 'element(./user/[id])',
          '/user/index.ts': 'element(./user/index)'
        },
        {
          '/about.config.ts': {},
          '/user/[id].config.ts': {},
          '/user/index.config.ts': {}
        }
      ],
      [
        '父页面 + 真子节点（同目录 index + 更深层页面）',
        {
          '/order/index.ts': 'element(./order/index)',
          '/order/detail.tsx': 'element(./order/detail)',
          '/order/detail/info.tsx': 'element(./order/detail/info)'
        },
        {
          '/order/index.config.ts': {},
          '/order/detail.config.ts': {},
          '/order/detail/info.config.ts': {}
        }
      ],
      [
        '占段布局容器（含同目录 index 页）',
        {
          '/admin/__layout__.tsx': 'element(./admin/__layout__)',
          '/admin/index.ts': 'element(./admin/index)',
          '/admin/settings.tsx': 'element(./admin/settings)'
        },
        {
          '/admin/__layout__.config.ts': {},
          '/admin/index.config.ts': {},
          '/admin/settings.config.ts': {}
        }
      ],
      [
        '占段布局容器（无同目录 index 页 → 靠 isLayout 豁免）',
        {
          '/console/__layout__.tsx': 'element(./console/__layout__)',
          '/console/logs.tsx': 'element(./console/logs)'
        },
        {
          '/console/__layout__.config.ts': {},
          '/console/logs.config.ts': {}
        }
      ],
      [
        'type: wrap 页面（靠 wrap 豁免）',
        {
          '/section.tsx': 'element(./section)',
          '/section/child.tsx': 'element(./section/child)'
        },
        {
          '/section.config.ts': { type: 'wrap' },
          '/section/child.config.ts': {}
        }
      ],
      [
        '分组目录成员（含带真子节点的成员）',
        {
          '/(marketing)/pricing.tsx': 'element(./marketing/pricing)',
          '/(marketing)/pricing/plan.tsx': 'element(./marketing/pricing/plan)'
        },
        {
          '/(marketing)/pricing.config.ts': {},
          '/(marketing)/pricing/plan.config.ts': {}
        }
      ]
    ]

    const vueFixtures: [
      string,
      Record<string, string>,
      Record<string, PageConfigBase>
    ][] = [
      [
        '普通 / 动态 / index 叶子',
        {
          '/about.vue': 'component(./about)',
          '/user/[id].vue': 'component(./user/[id])',
          '/user/index.ts': 'component(./user/index)'
        },
        {
          '/about.config.ts': {},
          '/user/[id].config.ts': {},
          '/user/index.config.ts': {}
        }
      ],
      [
        '父页面 + 真子节点（同目录 index + 更深层页面）',
        {
          '/order/index.ts': 'component(./order/index)',
          '/order/detail.vue': 'component(./order/detail)',
          '/order/detail/info.vue': 'component(./order/detail/info)'
        },
        {
          '/order/index.config.ts': {},
          '/order/detail.config.ts': {},
          '/order/detail/info.config.ts': {}
        }
      ],
      [
        '占段布局容器（含同目录 index 页）',
        {
          '/admin/__layout__.vue': 'component(./admin/__layout__)',
          '/admin/index.ts': 'component(./admin/index)',
          '/admin/settings.vue': 'component(./admin/settings)'
        },
        {
          '/admin/__layout__.config.ts': {},
          '/admin/index.config.ts': {},
          '/admin/settings.config.ts': {}
        }
      ],
      [
        '分组目录成员（含带真子节点的成员）',
        {
          '/(marketing)/pricing.vue': 'component(./marketing/pricing)',
          '/(marketing)/pricing/plan.vue': 'component(./marketing/pricing/plan)'
        },
        {
          '/(marketing)/pricing.config.ts': {},
          '/(marketing)/pricing/plan.config.ts': {}
        }
      ]
    ]

    it('不变量：带组件且有子节点的节点必有 index 子节点（跨夹具 · React）', () => {
      for (const [name, components, configs] of reactFixtures) {
        expect(
          findMissingIndexShell(
            buildTree(components, configs, reactAdapter),
            reactAdapter as FrameworkConfig
          ),
          `${name} 违反不变式`
        ).toEqual([])
      }
    })

    it('不变量：同上（跨夹具 · Vue）', () => {
      for (const [name, components, configs] of vueFixtures) {
        expect(
          findMissingIndexShell(
            buildTree(components, configs, vueAdapter),
            vueAdapter as FrameworkConfig
          ),
          `${name} 违反不变式`
        ).toEqual([])
      }
    })

    it('对照：摘掉豁免标记后识别器立刻判违规（豁免确有必要、断言有判别力）', () => {
      // wrap：有组件、有子节点、无 index 子节点 —— 全靠 type: 'wrap' 豁免
      const wrapTree = buildTree(
        {
          '/section.tsx': 'element(./section)',
          '/section/child.tsx': 'element(./section/child)'
        },
        {
          '/section.config.ts': { type: 'wrap' },
          '/section/child.config.ts': {}
        },
        reactAdapter
      )
      expect(
        findMissingIndexShell(wrapTree, reactAdapter as FrameworkConfig)
      ).toEqual([])
      expect(
        findMissingIndexShell(
          [{ ...wrapTree[0], type: undefined }],
          reactAdapter as FrameworkConfig
        )
      ).toEqual(['/section'])

      // 布局容器：有组件、有子节点、无 index 子节点 —— 全靠 isLayout 豁免
      const layoutTree = buildTree(
        {
          '/console/__layout__.tsx': 'element(./console/__layout__)',
          '/console/logs.tsx': 'element(./console/logs)'
        },
        {
          '/console/__layout__.config.ts': {},
          '/console/logs.config.ts': {}
        },
        reactAdapter
      )
      const console_ = layoutTree.find(r => r.path === '/console')!
      expect(
        findMissingIndexShell([console_], reactAdapter as FrameworkConfig)
      ).toEqual([])
      expect(
        findMissingIndexShell(
          [{ ...console_, isLayout: undefined }],
          reactAdapter as FrameworkConfig
        )
      ).toEqual(['/console'])
    })
  })
})
