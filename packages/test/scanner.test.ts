import { describe, expect, it } from 'vitest'
import {
  createScanner,
  reactHandlerConfig,
  vueHandlerConfig
} from '../plugin/src/core'

describe('core/scanner', () => {
  describe('createScanner function', () => {
    it('should export createScanner function', () => {
      expect(typeof createScanner).toBe('function')
    })

    it('should create a scanner function', () => {
      const scanner = createScanner(reactHandlerConfig)
      expect(typeof scanner).toBe('function')
    })
  })

  describe('reactHandlerConfig and vueHandlerConfig', () => {
    it('should export reactHandlerConfig and vueHandlerConfig', () => {
      expect(reactHandlerConfig).toBeDefined()
      expect(vueHandlerConfig).toBeDefined()
    })
  })
})
