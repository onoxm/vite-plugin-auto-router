import { describe, expect, it } from 'vitest'
import type { PageConfigBase, RouteObject } from '../plugin/src/core'
import {
  REACT_CONFIG,
  VUE_CONFIG,
  buildRouteTree,
  cleanIsRoot,
  createBaseRoutes,
  formatRoutes,
  replacePaths
} from '../plugin/src/core'

describe('core/routes', () => {
  describe('Framework configs', () => {
    it('REACT_CONFIG should be correctly defined', () => {
      expect(REACT_CONFIG.componentKey).toBe('element')
      expect(REACT_CONFIG.notFoundPath).toBe('/*')
      expect(REACT_CONFIG.indexKey).toBe('index')
      expect(REACT_CONFIG.indexValue).toBe(true)
    })

    it('VUE_CONFIG should be correctly defined', () => {
      expect(VUE_CONFIG.componentKey).toBe('component')
      expect(VUE_CONFIG.notFoundPath).toBe('/:pathMatch(.*)*')
      expect(VUE_CONFIG.indexKey).toBe('path')
      expect(VUE_CONFIG.indexValue).toBe('')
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
      const tree = buildRouteTree(routes, 'react')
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
        'react',
        REACT_CONFIG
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
        'react',
        REACT_CONFIG
      )

      expect(routes).toEqual([])
    })
  })

  describe('formatRoutes function', () => {
    it('should format flat routes correctly', async () => {
      const baseRoutes = [
        { path: '/', element: 'test-element' },
        { path: '/about', element: 'about-element' }
      ]

      const formatted = await formatRoutes(baseRoutes, 'react', REACT_CONFIG)

      expect(formatted).toBeInstanceOf(Array)
      expect(formatted.length).toBeGreaterThan(0)
    })
  })
})
