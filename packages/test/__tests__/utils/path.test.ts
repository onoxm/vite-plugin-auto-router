import { describe, expect, it } from 'vitest'
import {
  formatPagesDir,
  getRelativePath,
  getRelativeProjectPath,
  normalizePathWithWindows
} from '../../../plugin/src/utils/path'

describe('utils/path', () => {
  describe('formatPagesDir function', () => {
    it('should strip leading ./', () => {
      expect(formatPagesDir('./src/pages')).toBe('src/pages')
    })

    it('should strip leading /', () => {
      expect(formatPagesDir('/src/pages')).toBe('src/pages')
    })

    it('should strip trailing /', () => {
      expect(formatPagesDir('src/pages/')).toBe('src/pages')
    })

    it('should strip both leading ./ and trailing /', () => {
      expect(formatPagesDir('./pages/')).toBe('pages')
    })

    it('should handle plain directory', () => {
      expect(formatPagesDir('pages')).toBe('pages')
    })

    it('should handle nested directory', () => {
      expect(formatPagesDir('./src/routes/')).toBe('src/routes')
    })
  })

  describe('normalizePathWithWindows function', () => {
    it('should replace Windows backslashes with forward slashes', () => {
      expect(normalizePathWithWindows('C:\\path\\to\\file.ts')).toBe(
        'C:/path/to/file.ts'
      )
    })

    it('should leave Unix paths unchanged', () => {
      expect(normalizePathWithWindows('/path/to/file.ts')).toBe(
        '/path/to/file.ts'
      )
    })

    it('should handle mixed separators', () => {
      expect(normalizePathWithWindows('path\\to/file.ts')).toBe(
        'path/to/file.ts'
      )
    })

    it('should handle empty string', () => {
      expect(normalizePathWithWindows('')).toBe('')
    })
  })

  describe('getRelativePath function', () => {
    it('should return sibling path as ../target', () => {
      const rel = getRelativePath('./pages/index.ts', './pages/about.tsx')
      expect(rel.endsWith('about.tsx')).toBe(true)
    })

    it('should treat source file extension as file path', () => {
      const rel = getRelativePath('./pages/index.ts', './pages/about.ts')
      expect(rel).toBeDefined()
    })

    it('should handle directory-to-directory paths', () => {
      const rel = getRelativePath('./pages', './pages/sub')
      expect(rel).toBeDefined()
      expect(rel.length).toBeGreaterThan(0)
    })

    it('should handle absolute paths', () => {
      const rel = getRelativePath(
        '/project/src/pages/index.ts',
        '/project/src/components/Navbar.tsx'
      )
      expect(rel).toBeDefined()
      expect(rel.length).toBeGreaterThan(0)
    })
  })

  describe('getRelativeProjectPath function', () => {
    it('should return path relative to project root', () => {
      const result = getRelativeProjectPath(
        '/project/src/pages/index.ts',
        '/project'
      )
      expect(result).toBe('src/pages/index.ts')
    })

    it('should normalize Windows separators', () => {
      const result = getRelativeProjectPath(
        'C:\\project\\src\\pages\\index.ts',
        'C:\\project'
      )
      expect(result).not.toContain('\\')
      expect(result).toContain('/')
    })
  })
})
