import { describe, expect, it } from 'vitest'
import {
  REACT_GENERATOR_CONFIG,
  VUE_GENERATOR_CONFIG,
  type GeneratorConfig
} from '../plugin/src/core'

describe('core/generator', () => {
  describe('REACT_GENERATOR_CONFIG', () => {
    it('should have the correct framework type', () => {
      expect(REACT_GENERATOR_CONFIG.framework).toBe('react')
    })

    it('should have correct component key', () => {
      expect(REACT_GENERATOR_CONFIG.componentKey).toBe('element')
    })

    it('should have correct component extensions', () => {
      expect(REACT_GENERATOR_CONFIG.componentExts).toEqual(['.tsx', '.jsx'])
    })

    it('should have normalizeIndexPath function', () => {
      expect(typeof REACT_GENERATOR_CONFIG.normalizeIndexPath).toBe('function')
    })

    it('should normalize index paths correctly (TS)', () => {
      const normalized = REACT_GENERATOR_CONFIG.normalizeIndexPath!(
        'pages/index.tsx',
        true
      )
      expect(normalized).toContain('index.ts')
    })

    it('should normalize index paths correctly (JS)', () => {
      const normalized = REACT_GENERATOR_CONFIG.normalizeIndexPath!(
        'pages/index.jsx',
        false
      )
      expect(normalized).toContain('index.js')
    })
  })

  describe('VUE_GENERATOR_CONFIG', () => {
    it('should have the correct framework type', () => {
      expect(VUE_GENERATOR_CONFIG.framework).toBe('vue')
    })

    it('should have correct component key', () => {
      expect(VUE_GENERATOR_CONFIG.componentKey).toBe('component')
    })

    it('should have correct component extensions', () => {
      expect(VUE_GENERATOR_CONFIG.componentExts).toEqual(['.vue'])
    })

    it('should have normalizeIndexPath function', () => {
      expect(typeof VUE_GENERATOR_CONFIG.normalizeIndexPath).toBe('function')
    })

    it('should normalize index paths correctly (TS)', () => {
      const normalized = VUE_GENERATOR_CONFIG.normalizeIndexPath!(
        'views/index.vue',
        true
      )
      expect(normalized).toContain('index.ts')
    })

    it('should have filterComponentFiles function', () => {
      expect(typeof VUE_GENERATOR_CONFIG.filterComponentFiles).toBe('function')
    })
  })

  describe('GeneratorConfig interface', () => {
    it('should be able to create a mock config', () => {
      const mockConfig: GeneratorConfig = {
        framework: 'react',
        componentKey: 'test-element',
        componentExts: ['.test'],
        indexExts: ['index.test'],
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
