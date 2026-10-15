import { describe, expect, it } from 'vitest'
import {
  reactAdapter,
  vueAdapter
} from '../../../plugin/src/core/framework-adapters'
import {
  formatRoutesJson,
  formatRoutesPreview,
  type PreviewContext
} from '../../../plugin/src/core/preview'
import {
  buildRouteSnapshot,
  toRoutesJson
} from '../../../plugin/src/core/route-snapshot'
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
      expect(result).toContain('Routes preview (2 routes, 1 components)')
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
      expect(result).toContain('Routes preview (4 routes, 0 components)')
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

  describe('formatRoutesPreview - 分组标注', () => {
    it('should annotate a route that came from a group directory', () => {
      const routes: RouteObject[] = [
        {
          path: '/pricing',
          element: 'element(./pricing.tsx)',
          groupChain: ['marketing']
        }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('[group: marketing]')
    })

    it('should join a nested group chain with slash', () => {
      const routes: RouteObject[] = [
        { path: '/terms', groupChain: ['marketing', 'legal'] }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('[group: marketing/legal]')
    })

    it('should not annotate routes without a group', () => {
      const routes: RouteObject[] = [{ path: '/about' }]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).not.toContain('[group:')
    })
  })

  describe('formatRoutesPreview - 布局标注', () => {
    it('should annotate a layout container node', () => {
      const routes: RouteObject[] = [
        {
          path: '/order',
          element: 'element(./order/__layout__)',
          isLayout: true
        }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('[layout]')
    })

    it('should annotate the root layout container (isRoot + isLayout)', () => {
      const routes: RouteObject[] = [
        { path: '/', isRoot: true, isLayout: true }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('RootLayout')
      expect(result).toContain('[layout]')
    })

    it('should not annotate routes that are not layout containers', () => {
      const routes: RouteObject[] = [{ path: '/about' }]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).not.toContain('[layout]')
    })

    it('should put the layout marker before the group marker', () => {
      const routes: RouteObject[] = [
        { path: '/pricing', isLayout: true, groupChain: ['marketing'] }
      ]
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      const line = result.split('\n').find(l => l.includes('/pricing'))!
      expect(line.indexOf('[layout]')).toBeLessThan(line.indexOf('[group:'))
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
    it('should include target routes file path', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx({ routesPath: 'src/autoRouter.tsx' })
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('Routes file: src/autoRouter.tsx')
    })

    it('should reflect custom routesPath', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx({ routesPath: 'src/router/routes.ts' })
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('Routes file: src/router/routes.ts')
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
      expect(result).toContain('Routes preview (4 routes, 4 components)')
      expect(result).toContain('(index)')
      expect(result).toContain('Home')
      expect(result).toContain('/users')
      expect(result).toContain(':id')
      expect(result).toContain('UserDetail')
      expect(result).toContain('Routes file: src/autoRouter.ts')
    })
  })

  describe('formatRoutesPreview - 空路由', () => {
    it('should handle empty routes array', () => {
      const routes: RouteObject[] = []
      const ctx = makeCtx()
      const result = formatRoutesPreview(routes, reactAdapter, ctx)
      expect(result).toContain('Routes preview (0 routes, 0 components)')
      expect(result).toContain('Routes:')
    })
  })

  describe('formatRoutesJson - 结构与可解析性', () => {
    it('should output pretty-printed JSON parseable by JSON.parse', () => {
      const routes: RouteObject[] = [{ path: '/' }, { path: '/about' }]
      const ctx = makeCtx()
      const result = formatRoutesJson(routes, reactAdapter, ctx)
      expect(result).toContain('\n')
      expect(result).toContain('  "framework"')
      expect(() => JSON.parse(result)).not.toThrow()
    })

    it('should include framework and routes file path', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx({ routesPath: 'src/autoRouter.tsx' })
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.framework).toBe('react')
      expect(parsed.routesFile).toBe('src/autoRouter.tsx')
    })

    it('should include framework vue for vueAdapter', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx()
      const parsed = JSON.parse(formatRoutesJson(routes, vueAdapter, ctx))
      expect(parsed.framework).toBe('vue')
    })

    it('should include route and component counts', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          children: [{ path: '/about' }, { path: '/users' }]
        }
      ]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          ['element(./home.tsx)', { path: './home.tsx', componentName: 'Home' }]
        ])
      })
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.routeCount).toBe(3)
      expect(parsed.componentCount).toBe(1)
    })
  })

  describe('formatRoutesJson - 路由树序列化', () => {
    it('should serialize nested routes with children arrays', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          element: 'element(./root.tsx)',
          children: [
            { path: '/about', element: 'element(./about.tsx)' },
            {
              path: '/users',
              children: [{ path: ':id', element: 'element(./user.tsx)' }]
            }
          ]
        }
      ]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          [
            'element(./root.tsx)',
            { path: './root.tsx', componentName: 'Root' }
          ],
          [
            'element(./about.tsx)',
            { path: './about.tsx', componentName: 'About' }
          ],
          ['element(./user.tsx)', { path: './user.tsx', componentName: 'User' }]
        ])
      })
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.routes).toHaveLength(1)
      expect(parsed.routes[0].path).toBe('/')
      expect(parsed.routes[0].component).toBe('Root')
      expect(parsed.routes[0].children).toHaveLength(2)
      expect(parsed.routes[0].children[0].component).toBe('About')
      expect(parsed.routes[0].children[1].children[0].path).toBe(':id')
      expect(parsed.routes[0].children[1].children[0].component).toBe('User')
    })

    it('should include the group chain for a grouped route', () => {
      const routes: RouteObject[] = [
        { path: '/pricing', groupChain: ['marketing', 'legal'] }
      ]
      const ctx = makeCtx()
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.routes[0].group).toEqual(['marketing', 'legal'])
    })

    it('should omit the group field for a route without a group', () => {
      const routes: RouteObject[] = [{ path: '/about' }]
      const ctx = makeCtx()
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.routes[0]).not.toHaveProperty('group')
    })

    it('should mark a layout container node with layout flag', () => {
      const routes: RouteObject[] = [
        {
          path: '/order',
          isLayout: true,
          element: 'element(./order/__layout__)'
        }
      ]
      const ctx = makeCtx()
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.routes[0].layout).toBe(true)
    })

    it('should omit the layout field for a route that is not a layout container', () => {
      const routes: RouteObject[] = [{ path: '/about' }]
      const ctx = makeCtx()
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.routes[0]).not.toHaveProperty('layout')
    })

    it('should mark React index routes with index flag', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          children: [
            { index: true, element: 'element(./home.tsx)' } as RouteObject
          ]
        }
      ]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          ['element(./home.tsx)', { path: './home.tsx', componentName: 'Home' }]
        ])
      })
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.routes[0].children[0].index).toBe(true)
      expect(parsed.routes[0].children[0].component).toBe('Home')
    })

    it('should mark Vue index routes (path="") with index flag', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          children: [{ path: '', component: 'component(./home.vue)' }]
        }
      ]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          [
            'component(./home.vue)',
            { path: './home.vue', componentName: 'Home' }
          ]
        ])
      })
      const parsed = JSON.parse(formatRoutesJson(routes, vueAdapter, ctx))
      expect(parsed.routes[0].children[0].index).toBe(true)
    })

    it('should omit component field when key not in cachedRoutes', () => {
      const routes: RouteObject[] = [
        { path: '/home', element: 'element(./home.tsx)' }
      ]
      const ctx = makeCtx()
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.routes[0].component).toBeUndefined()
    })

    it('should omit children field when route has no children', () => {
      const routes: RouteObject[] = [{ path: '/about' }]
      const ctx = makeCtx()
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.routes[0].children).toBeUndefined()
    })

    it('should keep raw path value without (index) decoration', () => {
      const routes: RouteObject[] = [
        {
          path: '/',
          children: [{ path: '', component: 'component(./home.vue)' }]
        }
      ]
      const ctx = makeCtx()
      const result = formatRoutesJson(routes, vueAdapter, ctx)
      expect(result).not.toContain('(index)')
    })
  })

  describe('formatRoutesJson - 组件与配置导入', () => {
    it('should list resolved components with name and path', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          [
            'element(./home.tsx)',
            { path: './home.tsx', componentName: 'Home' }
          ],
          [
            'element(./about.tsx)',
            { path: './about.tsx', componentName: 'About' }
          ]
        ])
      })
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.components).toHaveLength(2)
      expect(parsed.components).toContainEqual({
        name: 'Home',
        path: './home.tsx'
      })
      expect(parsed.components).toContainEqual({
        name: 'About',
        path: './about.tsx'
      })
    })

    it('should list config imports with name, source and kind', () => {
      const routes: RouteObject[] = [{ path: '/' }]
      const ctx = makeCtx({
        cachedConfigImports: new Map([
          [
            './home.config:default:Loading',
            { name: 'Loading', source: './home.config', kind: 'default' }
          ],
          [
            './user.config:named:getUser',
            { name: 'getUser', source: './user.config', kind: 'named' }
          ]
        ])
      })
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.configImports).toHaveLength(2)
      expect(parsed.configImports).toContainEqual({
        name: 'Loading',
        source: './home.config',
        kind: 'default'
      })
      expect(parsed.configImports).toContainEqual({
        name: 'getUser',
        source: './user.config',
        kind: 'named'
      })
    })

    it('should output empty arrays for empty components and imports', () => {
      const routes: RouteObject[] = []
      const ctx = makeCtx()
      const parsed = JSON.parse(formatRoutesJson(routes, reactAdapter, ctx))
      expect(parsed.components).toEqual([])
      expect(parsed.configImports).toEqual([])
      expect(parsed.routes).toEqual([])
    })
  })

  describe('formatRoutesJson - 输出逐字节锁定', () => {
    it('代表性树形的序列化结果与历史契约逐字节一致', () => {
      // 归一序列化实现后，json 输出必须逐字节不变（roadmap 0.13.x 验收项）。
      // 这条锁住完整字符串：字段增删 / 顺序调整 / 空格变化都会让它变红
      const routes: RouteObject[] = [
        {
          path: '/',
          isRoot: true,
          isLayout: true,
          children: [
            { index: true, element: 'element(./home.tsx)' },
            {
              path: '/pricing',
              element: 'element(./pricing.tsx)',
              groupChain: ['marketing']
            }
          ]
        }
      ]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          [
            'element(./home.tsx)',
            { path: './home.tsx', componentName: 'Home' }
          ],
          [
            'element(./pricing.tsx)',
            { path: './pricing.tsx', componentName: 'Pricing' }
          ]
        ]),
        cachedConfigImports: new Map([
          [
            './home.config:default:defineConfig',
            { name: 'defineConfig', source: './home.config', kind: 'default' }
          ]
        ])
      })
      expect(formatRoutesJson(routes, reactAdapter, ctx))
        .toMatchInlineSnapshot(`
        "{
          "framework": "react",
          "routesFile": "src/autoRouter.tsx",
          "routeCount": 3,
          "componentCount": 2,
          "routes": [
            {
              "path": "/",
              "layout": true,
              "children": [
                {
                  "path": "",
                  "index": true,
                  "component": "Home"
                },
                {
                  "path": "/pricing",
                  "group": [
                    "marketing"
                  ],
                  "component": "Pricing"
                }
              ]
            }
          ],
          "components": [
            {
              "name": "Home",
              "path": "./home.tsx"
            },
            {
              "name": "Pricing",
              "path": "./pricing.tsx"
            }
          ],
          "configImports": [
            {
              "name": "defineConfig",
              "source": "./home.config",
              "kind": "default"
            }
          ]
        }"
      `)
    })
  })

  describe('route-snapshot - 快照与 JSON 投影', () => {
    it('快照保留 isRoot 展示字段，JSON 投影剔除它', () => {
      const routes: RouteObject[] = [{ path: '/', isRoot: true }]
      const ctx = makeCtx()

      const snapshot = buildRouteSnapshot(routes, reactAdapter, ctx)
      // tree 渲染要靠 isRoot 判定 RootLayout，故快照里保留
      expect(snapshot.routes[0].isRoot).toBe(true)

      // json 契约不含 isRoot，故投影时剔除（保证输出不变）
      const json = toRoutesJson(snapshot)
      expect(json.routes[0]).not.toHaveProperty('isRoot')
    })

    it('真值字段成对断言：快照与投影在共有字段上一致', () => {
      const routes: RouteObject[] = [
        {
          path: '/pricing',
          element: 'element(./pricing.tsx)',
          groupChain: ['a']
        }
      ]
      const ctx = makeCtx({
        cachedRoutes: new Map([
          [
            'element(./pricing.tsx)',
            { path: './pricing.tsx', componentName: 'Pricing' }
          ]
        ])
      })

      const snapshot = buildRouteSnapshot(routes, reactAdapter, ctx)
      const json = toRoutesJson(snapshot)

      expect(snapshot.routeCount).toBe(1)
      expect(json.routeCount).toBe(snapshot.routeCount)
      expect(json.routes[0]).toEqual({
        path: '/pricing',
        group: ['a'],
        component: 'Pricing'
      })
    })
  })
})
