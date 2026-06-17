import { describe, expect, it } from 'vitest'
import { extractIdentifier } from '../../../plugin/src/utils'

describe('utils/extractIdentifier', () => {
  it('should extract identifier from config pattern', () => {
    const configPattern = '**/*.config.{js,ts}'
    expect(extractIdentifier(configPattern)).toBe('.config.')
  })

  it('should extract identifier from meta pattern', () => {
    const configPattern = '**/*.meta.js'
    expect(extractIdentifier(configPattern)).toBe('.meta.')
  })

  it('should extract identifier from multi-segment pattern', () => {
    const configPattern = '**/*.a.b.c.ts'
    expect(extractIdentifier(configPattern)).toBe('.a.b.c.')
  })

  it('should return default for empty string', () => {
    expect(extractIdentifier('')).toBe('.config.')
  })

  it('should return default for pattern without **/', () => {
    expect(extractIdentifier('*.config.ts')).toBe('.config.')
  })

  it('should return default for plain filename', () => {
    expect(extractIdentifier('route.config.ts')).toBe('.config.')
  })

  it('should return default when only **/ exists but no extension', () => {
    expect(extractIdentifier('**/*')).toBe('.config.')
  })

  it('should handle single extension in braces', () => {
    expect(extractIdentifier('**/*.config.{ts}')).toBe('.config.')
  })

  it('should handle tsx/jsx extensions', () => {
    expect(extractIdentifier('**/*.config.{ts,tsx,js,jsx}')).toBe('.config.')
  })

  it('should handle pattern with leading slash', () => {
    expect(extractIdentifier('/**/*.config.{js,ts}')).toBe('.config.')
  })

  it('should handle custom meta identifier', () => {
    expect(extractIdentifier('**/*.meta.{js,ts}')).toBe('.meta.')
  })

  it('should handle route config identifier', () => {
    expect(extractIdentifier('**/*.route.ts')).toBe('.route.')
  })

  it('should handle single file extension', () => {
    expect(extractIdentifier('**/*.config.ts')).toBe('.config.')
  })

  it('should handle single file extension with js', () => {
    expect(extractIdentifier('**/*.config.js')).toBe('.config.')
  })

  it('should handle page.config style', () => {
    expect(extractIdentifier('**/*.page.config.ts')).toBe('.page.config.')
  })

  it('should return consistent results for same input', () => {
    const pattern = '**/*.config.{ts,js}'
    const result1 = extractIdentifier(pattern)
    const result2 = extractIdentifier(pattern)
    expect(result1).toBe(result2)
  })
})
