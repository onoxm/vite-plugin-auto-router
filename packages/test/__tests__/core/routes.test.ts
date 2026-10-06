import { describe, expect, it } from 'vitest'
import {
  reactAdapter,
  vueAdapter
} from '../../../plugin/src/core/framework-adapters'
// 直引各符号的真实归属模块：routes-builder 的转发层已删除（见其文件头注释）
import { buildRouteTree } from '../../../plugin/src/core/route-tree'
import {
  extractGroupChain,
  getBasename,
  getComponentExt,
  getCompPathFromConfig,
  getConfigFileName,
  getDirname,
  getRawPathFromConfig,
  isGroupSegment,
  normalizePath,
  stripGroupSegments
} from '../../../plugin/src/core/route-paths'
import {
  cleanIsRoot,
  removeEmptyChildren,
  replacePaths,
  stripGroupChain
} from '../../../plugin/src/core/route-transforms'
import {
  createBaseRoutes,
  formatRoutes,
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

      const indexChild = formatted[0].children?.find(c => c.index === true)
      expect(indexChild).toBeDefined()
      expect(indexChild).not.toHaveProperty('groupChain')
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

  describe('stripGroupChain function', () => {
    it('should strip groupChain from flat routes', () => {
      const routes: RouteObject[] = [
        { path: '/pricing', element: 'x', groupChain: ['marketing'] }
      ]
      const result = stripGroupChain(routes)
      expect(result[0]).not.toHaveProperty('groupChain')
      expect(result[0].path).toBe('/pricing')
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
      const result = stripGroupChain(routes)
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
      const result = stripGroupChain(routes)

      expect(result[0]).not.toBe(route)
      expect(result[0].element).toBe('x')
      expect(result[0].children?.[0].path).toBe('child')
      // 入参保持不变：预览已消费过 groupChain
      expect(route.groupChain).toEqual(['marketing'])
      expect(route.children?.[0].groupChain).toEqual(['marketing'])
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
      expect(formatted[0].children).toBeDefined()
      expect((formatted[0].children![0] as any).index).toBe(true)

      const finalRoutes = replacePaths(formatted)

      expect(finalRoutes.length).toBe(1)
      expect(finalRoutes[0].path).toBe('/custom-about')
      expect(finalRoutes[0]).not.toHaveProperty('replacePath')
      expect(finalRoutes[0].children).toBeDefined()
      expect(finalRoutes[0].children![0].path).toBe('')
      expect((finalRoutes[0].children![0] as any).title).toBe('About')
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
})
