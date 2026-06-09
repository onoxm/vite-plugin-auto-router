import { describe, expect, it } from 'vitest'
import { generateHMRRoutes } from '../plugin/src/core/hmr'

describe('core/hmr', () => {
  describe('generateHMRRoutes function', () => {
    it('should export generateHMRRoutes function', () => {
      expect(typeof generateHMRRoutes).toBe('function')
    })
  })
})
