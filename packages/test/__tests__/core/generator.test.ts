import { describe, expect, it } from 'vitest'
import type { GeneratorConfig } from '../../../plugin/src/core/framework-adapters'
import {
  reactAdapter,
  vueAdapter
} from '../../../plugin/src/core/framework-adapters'

describe('core/generator', () => {
  describe('reactAdapter', () => {
    it('should have the correct framework type', () => {
      expect(reactAdapter.framework).toBe('react')
    })

    it('should have correct component key', () => {
      expect(reactAdapter.componentKey).toBe('element')
    })

    it('should have correct component extensions', () => {
      expect(reactAdapter.componentExts).toEqual(['.tsx', '.jsx'])
    })

    it('should have normalizeIndexPath function', () => {
      expect(typeof reactAdapter.normalizeIndexPath).toBe('function')
    })

    it('should normalize index paths correctly (TS)', () => {
      const normalized = reactAdapter.normalizeIndexPath(
        'pages/index.tsx',
        true
      )
      expect(normalized).toContain('index.ts')
    })

    it('should normalize index paths correctly (JS)', () => {
      const normalized = reactAdapter.normalizeIndexPath(
        'pages/index.jsx',
        false
      )
      expect(normalized).toContain('index.js')
    })
  })

  describe('vueAdapter', () => {
    it('should have the correct framework type', () => {
      expect(vueAdapter.framework).toBe('vue')
    })

    it('should have correct component key', () => {
      expect(vueAdapter.componentKey).toBe('component')
    })

    it('should have correct component extensions', () => {
      expect(vueAdapter.componentExts).toEqual(['.vue'])
    })

    it('should have normalizeIndexPath function', () => {
      expect(typeof vueAdapter.normalizeIndexPath).toBe('function')
    })

    it('should normalize index paths correctly (TS)', () => {
      const normalized = vueAdapter.normalizeIndexPath('views/index.vue', true)
      expect(normalized).toContain('index.ts')
    })

    it('should have filterComponentFiles function', () => {
      expect(typeof vueAdapter.filterComponentFiles).toBe('function')
    })
  })

  describe('GeneratorConfig interface', () => {
    it('should be able to create a mock config', () => {
      const mockConfig: GeneratorConfig = {
        framework: 'react',
        componentKey: 'test-element',
        componentExts: ['.test'],
        notFoundPath: '/404',
        indexKey: 'index',
        indexValue: true,
        indexExts: ['index.test'],
        normalizedIndexExts: ['index.ts'],
        autoRouterExts: { ts: '.ts', js: '.js' },
        normalizeIndexPath: (filePath: string, _isTs: boolean) => filePath,
        generateTemplate: () => '',
        formatTemplate: () => '',
        generateImportList: () => [],
        generateComponentList: () => []
      }
      expect(mockConfig).toBeDefined()
      expect(mockConfig.framework).toBe('react')
      expect(mockConfig.componentKey).toBe('test-element')
    })
  })
})
