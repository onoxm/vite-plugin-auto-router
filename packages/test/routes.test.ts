import { describe, expect, it } from 'vitest'
import { reactAdapter, vueAdapter } from '../plugin/src/core/framework-config'
import {
  buildRouteTree,
  cleanIsRoot,
  createBaseRoutes,
  formatRoutes,
  replacePaths,
  type FrameworkConfig,
  type RouteObject
} from '../plugin/src/core/routes'
import type { PageConfigBase } from '../plugin/src/core/scanner'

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
  })

  describe('createBaseRoutes function', () => {
    it('should create base routes from component and config files', async () => {
      const components = {
        '/index.tsx': 'element(./index)'
      }
      const configs: Record<string, PageConfigBase> = {
        '/index.config.tsx': {}
      }

      const routes = await createBaseRoutes(
        components,
        configs,
        'pages',
        true,
        false,
        false,
        reactAdapter as FrameworkConfig,
        '**/*.config.{ts,tsx,js,jsx}'
      )

      expect(routes).toBeInstanceOf(Array)
    })

    it('should return empty array when no components match', async () => {
      const components: Record<string, string> = {}
      const configs: Record<string, PageConfigBase> = {}

      const routes = await createBaseRoutes(
        components,
        configs,
        'pages',
        true,
        false,
        false,
        reactAdapter as FrameworkConfig,
        '**/*.config.{ts,tsx,js,jsx}'
      )

      expect(routes).toEqual([])
    })
  })

  describe('formatRoutes function', () => {
    it('should format flat routes correctly', async () => {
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
  })
})
