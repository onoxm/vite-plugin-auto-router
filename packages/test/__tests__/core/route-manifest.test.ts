import { describe, expect, it } from 'vitest'
import {
  reactAdapter,
  vueAdapter
} from '../../../plugin/src/core/framework-adapters'
import { buildRouteManifest } from '../../../plugin/src/core/route-manifest'
import {
  createBaseRoutes,
  formatRoutes,
  type FrameworkConfig,
  type RouteObject
} from '../../../plugin/src/core/routes-builder'

const manifest = (routes: RouteObject[], adapter = reactAdapter) =>
  buildRouteManifest({
    routes,
    config: adapter,
    cachedRoutes: new Map([
      ['Home', { path: 'src/pages/index.tsx', componentName: 'Home' }],
      [
        'OrderLayout',
        { path: 'src/pages/order/__layout__.tsx', componentName: 'OrderLayout' }
      ],
      [
        'OrderIndex',
        { path: 'src/pages/order/index.tsx', componentName: 'OrderIndex' }
      ],
      [
        'OrderDetail',
        { path: 'src/pages/order/detail.tsx', componentName: 'OrderDetail' }
      ]
    ])
  })

describe('core/route-manifest', () => {
  it('把嵌套路由拼成绝对路径，并把 :id 转回 [id]', () => {
    const result = manifest([
      {
        path: '/order',
        children: [
          {
            path: 'detail',
            children: [{ path: ':id', element: 'OrderDetail' }]
          }
        ]
      }
    ])

    expect(result.routes).toHaveLength(1)
    expect(result.routes[0]).toMatchObject({
      path: '/order/detail/[id]',
      name: '/order/detail/[id]',
      params: ['id'],
      component: 'OrderDetail',
      componentPath: 'src/pages/order/detail.tsx',
      parentPath: '/order/detail'
    })
    expect(result.meta).toEqual({
      paths: ['/order/detail/[id]'],
      patterns: { '/order/detail/[id]': { id: 'string' } },
      names: { '/order/detail/[id]': '/order/detail/[id]' }
    })
  })

  it('index 子路由取父路径，并且不产出结构父节点的重复记录', () => {
    const result = manifest([
      {
        path: '/',
        element: 'RootLayout',
        children: [{ index: true, element: 'Home' }]
      }
    ])

    expect(result.routes).toHaveLength(1)
    expect(result.routes[0]).toMatchObject({
      path: '/',
      index: true,
      component: 'Home'
    })
  })

  it('Vue 的 path: "" index 路由同样取父路径', () => {
    const result = manifest(
      [
        { path: '/', children: [{ path: '', component: 'Home' }] },
        {
          path: '/order',
          isLayout: true,
          component: 'OrderLayout',
          children: [{ path: '', component: 'OrderIndex' }]
        }
      ],
      vueAdapter
    )

    expect(result.routes.map(route => route.path)).toEqual(['/', '/order'])
    expect(result.routes.every(route => route.index)).toBe(true)
    expect(result.meta.paths).toEqual(['/', '/order'])
  })

  it('404 保留原生通配语法，且不进入 meta', () => {
    const result = manifest([
      { path: '/', index: true, element: 'Home' },
      { path: '/*', element: 'NotFound' }
    ])

    expect(result.routes[1]).toMatchObject({ path: '/*', notFound: true })
    expect(result.meta.paths).toEqual(['/'])
    expect(result.meta.names).toEqual({ '/': '/' })
  })

  it('剔除内部字段，只把用户配置交给 preset', () => {
    const result = manifest([
      {
        path: '/a',
        element: 'Home',
        replacePath: '/a',
        groupChain: ['marketing'],
        layoutChain: [],
        layoutFiles: ['src/pages/__layout__.tsx'],
        isLayout: false,
        meta: { title: 'A' }
      }
    ])

    expect(result.routes[0].groups).toEqual(['marketing'])
    expect(result.routes[0].layouts).toEqual(['src/pages/__layout__.tsx'])
    expect(result.routes[0].config).toEqual({ meta: { title: 'A' } })
  })

  it('布局容器不产出记录，但布局文件路径会传给页面', () => {
    const base = createBaseRoutes({
      pagesComponent: {
        '/index.ts': 'Home',
        '/order/__layout__.tsx': 'OrderLayout',
        '/order/index.ts': 'OrderIndex',
        '/order/detail.tsx': 'OrderDetail'
      },
      pagesConfig: {
        '/index.config.ts': {},
        '/order/__layout__.config.ts': {},
        '/order/index.config.ts': {},
        '/order/detail.config.ts': {}
      },
      pagesDir: 'pages',
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: reactAdapter as FrameworkConfig,
      configPattern: '**/*.config.{ts,tsx,js,jsx}'
    })
    const formatted = formatRoutes(base, reactAdapter as FrameworkConfig)
    const result = manifest(formatted)

    expect(result.routes.map(route => route.path)).toEqual([
      '/',
      '/order',
      '/order/detail'
    ])
    expect(result.routes[1]).toMatchObject({ index: true })
    expect(result.routes[1].layouts).toEqual(['order/__layout__.tsx'])
    expect(result.routes[2].layouts).toEqual(['order/__layout__.tsx'])
  })

  it('显式 name 覆盖默认值，且不再重复出现在 config 里', () => {
    const result = manifest([
      { path: '/a', element: 'Home', name: 'home', meta: { title: 'A' } }
    ])

    expect(result.routes[0].name).toBe('home')
    expect(result.routes[0].config).toEqual({ meta: { title: 'A' } })
    expect(result.meta.names).toEqual({ home: '/a' })
  })

  it('name 不是非空字符串时抛错', () => {
    expect(() => manifest([{ path: '/a', element: 'Home', name: '' }])).toThrow(
      /Invalid route name on "\/a"/
    )

    expect(() => manifest([{ path: '/a', element: 'Home', name: 1 }])).toThrow(
      /Invalid route name on "\/a"/
    )
  })

  it('派生名撞上显式名时抛错', () => {
    expect(() =>
      manifest([
        { path: '/a', element: 'Home' },
        { path: '/b', element: 'Home', name: '/a' }
      ])
    ).toThrow(/Duplicate route name "\/a"/)
  })

  it('显式名重复时抛错并点名来源文件', () => {
    expect(() =>
      manifest([
        { path: '/a', element: 'Home', name: 'dup' },
        { path: '/b', element: 'OrderDetail', name: 'dup' }
      ])
    ).toThrow(/src\/pages\/order\/detail\.tsx/)
  })
})
