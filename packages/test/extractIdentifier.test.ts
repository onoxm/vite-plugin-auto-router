import { describe, expect, it } from 'vitest'
import { extractIdentifier } from '../plugin/src/utils'

describe('utils/glob', () => {
  describe('extractIdentifier function', () => {
    it('should extract identifier from config pattern', () => {
      const configPattern = '**/*.config.{js,ts}'
      expect(extractIdentifier(configPattern)).toBe('.config.')
    })

    it('should extract identifier from config pattern', () => {
      const configPattern = '**/*.meta.js'
      expect(extractIdentifier(configPattern)).toBe('.meta.')
    })

    it('should extract identifier from config pattern', () => {
      const configPattern = '**/*.a.b.c.ts'
      expect(extractIdentifier(configPattern)).toBe('.a.b.c.')
    })
  })
})
