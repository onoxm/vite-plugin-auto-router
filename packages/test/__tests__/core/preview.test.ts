import { describe, expect, it } from 'vitest'
import {
  reactAdapter,
  vueAdapter
} from '../../../plugin/src/core/framework-adapters'
import {
  formatRoutesPreview,
  type PreviewContext
} from '../../../plugin/src/core/preview'
import type { RouteObject } from '../../../plugin/src/core/routes-builder'
import type {
  CachedRoute,
  ConfigImport
} from '../../../plugin/src/core/scanner'

function makeCtx(overrides: Partial<PreviewContext> = {}): PreviewContext {
  return {
    cachedRoutes: new Map<string, CachedRoute>(),
    cachedConfigImports: new Map<string, ConfigImport>(),
    routesPath: 'src/autoRouter.tsx',
    ...overrides
  }
}

describe('core/preview', () => {
  describe('formatRoutesPreview - 统计行', () => {
    it('should include route count and component count', () => {
      const routes: RouteObject[] = [{ path: '/' }, { path: '/about' }]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          ['element(./home.tsx)', { path: './home.tsx', componentName: 'Home' }]
        ])
      })
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('Dry run preview (2 routes, 1 components)')
    })

    it('should count nested routes recursively', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          children: [
            { path: '/about' },
            { path: '/users', children: [{ path: ':id' }] }
          ]
        }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('Dry run preview (4 routes, 0 components)')
    })
  })

  describe('formatRoutesPreview - 树形渲染', () => {
    it('should render flat routes with tree characters', () => {
      const routes: RouteObject[] = [{ path: '/' }, { path: '/about' }]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('├── /')
      expect(result).toContain('└── /about')
    })

    it('should render nested routes with correct indentation', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          children: [{ path: '/about' }]
        }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      const lines = result.split('\n')
      expect(lines.some(l => l.includes('└── /'))).toBe(true)
      expect(lines.some(l => l.includes('    └── /about'))).toBe(true)
    })

    it('should render multiple children with ├── and └──', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          children: [{ path: '/about' }, { path: '/users' }]
        }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      const lines = result.split('\n')
      expect(lines.some(l => l.includes('├── /about'))).toBe(true)
      expect(lines.some(l => l.includes('└── /users'))).toBe(true)
    })

    it('should render vertical line prefix for non-last siblings', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          children: [
            { path: '/about', children: [{ path: 'detail' }] },
            { path: '/users' }
          ]
        }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      const lines = result.split('\n')
      // /about 的子节点 detail 应有 │   前缀（因为 /about 不是最后一个子节点）
      expect(lines.some(l => l.includes('│   └── detail'))).toBe(true)
    })
  })

  describe('formatRoutesPreview - 索引路由', () => {
    it('should render React index route as (index)', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          children: [{ index: true } as RouteObject]
        }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('(index)')
    })

    it('should render Vue index route (path="") as (index) when child', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          children: [{ path: '' }]
        }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, vueAdapter, ctx)
      expect(result).toContain('(index)')
    })

    it('should not treat top-level path="/" as index for Vue', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, vueAdapter, ctx)
      expect(result).not.toContain('(index)')
      expect(result).toContain('└── /')
    })
  })

  describe('formatRoutesPreview - 根布局', () => {
    it('should show RootLayout for isRoot route without component', () => {
      const routes: RouteObject[] = [{ path: '/', isRoot: true }]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('RootLayout')
    })

    it('should show RootLayout for top-level path=/ without component', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('RootLayout')
    })

    it('should show resolved component name over RootLayout fallback', () => {
      const routes: RouteObject[] = [
        { path: '/', isRoot: true, element: 'element(./layout.tsx)' }
      ]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          [
            'element(./layout.tsx)',
            { path: './layout.tsx', componentName: 'AppLayout' }
          ]
        ])
      })
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('AppLayout')
    })
  })

  describe('formatRoutesPreview - 组件名解析', () => {
    it('should resolve component name from cachedRoutes', () => {
      const routes: RouteObject[] = [
        { path: '/home', element: 'element(./home.tsx)' }
      ]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          ['element(./home.tsx)', { path: './home.tsx', componentName: 'Home' }]
        ])
      })
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('Home')
    })

    it('should not show component name when key not in cachedRoutes', () => {
      const routes: RouteObject[] = [
        { path: '/home', element: 'element(./home.tsx)' }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('└── /home')
      const line = result.split('\n').find(l => l.includes('/home'))
      expect(line).not.toContain('Home')
    })

    it('should resolve Vue component name using component key', () => {
      const routes: RouteObject[] = [
        { path: '/about', component: 'component(./about.vue)' }
      ]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          [
            'component(./about.vue)',
            { path: './about.vue', componentName: 'About' }
          ]
        ])
      })
      const result = formatRoutesPreview(routes, vueAdapter, ctx)
      expect(result).toContain('About')
    })
  })

  describe('formatRoutesPreview - 配置导入', () => {
    it('should list config imports', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx({
        cachedConfigImports: new Map([
          [
            './home.config:default:defineConfig',
            { name: 'defineConfig', source: './home.config', kind: 'default' }
          ],
          [
            './user.config:named:getUser',
            { name: 'getUser', source: './user.config', kind: 'named' }
          ]
        ])
      })
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('Config imports (2):')
      expect(result).toContain('- defineConfig from ./home.config')
      expect(result).toContain('- getUser from ./user.config')
    })

    it('should show 0 imports when empty', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('Config imports (0):')
    })
  })

  describe('formatRoutesPreview - 目标路径', () => {
    it('should include target path with dry-run note', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx({ routesPath: 'src/autoRouter.tsx' })
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain(
        'Would write to: src/autoRouter.tsx (skipped in dry-run mode)'
      )
    })

    it('should reflect custom routesPath', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx({ routesPath: 'src/router/routes.ts' })
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('Would write to: src/router/routes.ts')
    })
  })

  describe('formatRoutesPreview - Vue 完整流程', () => {
    it('should render Vue routes with index, nested, and component names', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          component: 'component(./layout.vue)',
          children: [
            { path: '', component: 'component(./home.vue)' },
            {
              path: '/users',
              component: 'component(./users.vue)',
              children: [
                { path: ':id', component: 'component(./user-detail.vue)' }
              ]
            }
          ]
        }
      ]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          [
            'component(./layout.vue)',
            { path: './layout.vue', componentName: 'Layout' }
          ],
          [
            'component(./home.vue)',
            { path: './home.vue', componentName: 'Home' }
          ],
          [
            'component(./users.vue)',
            { path: './users.vue', componentName: 'Users' }
          ],
          [
            'component(./user-detail.vue)',
            { path: './user-detail.vue', componentName: 'UserDetail' }
          ]
        ]),
        routesPath: 'src/autoRouter.ts'
      })
      const result = formatRoutesPreview(routes, vueAdapter, ctx)
      expect(result).toContain('Dry run preview (4 routes, 4 components)')
      expect(result).toContain('(index)')
      expect(result).toContain('Home')
      expect(result).toContain('/users')
      expect(result).toContain(':id')
      expect(result).toContain('UserDetail')
      expect(result).toContain('Would write to: src/autoRouter.ts')
    })
  })

  describe('formatRoutesPreview - 空路由', () => {
    it('should handle empty routes array', () => {
      const routes: RouteObject[] = []
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('Dry run preview (0 routes, 0 components)')
      expect(result).toContain('Routes:')
    })
  })
})
