import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  formatPagesDir,
  getRelativePath,
  getRelativeProjectPath,
  normalizePathWithWindows,
  replaceBasename,
  stripDirPrefix,
  toRelativeSpecifier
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

  describe('toRelativeSpecifier function', () => {
    it('should add ./ prefix to bare relative path', () => {
      // pagesDir 落在 routesPath 所在目录之下时，path.relative 会返回
      // `pages/foo.tsx` 这类不带前缀的路径，直接用作 import 说明符会被当作裸模块
      expect(toRelativeSpecifier('pages/foo.tsx')).toBe('./pages/foo.tsx')
    })

    it('should keep ../ prefix untouched', () => {
      expect(toRelativeSpecifier('../pages/foo.tsx')).toBe('../pages/foo.tsx')
    })

    it('should keep ./ prefix untouched', () => {
      expect(toRelativeSpecifier('./pages/foo.tsx')).toBe('./pages/foo.tsx')
    })

    it('should keep absolute path untouched', () => {
      expect(toRelativeSpecifier('/abs/pages/foo.tsx')).toBe(
        '/abs/pages/foo.tsx'
      )
    })

    it('should handle bare file name', () => {
      expect(toRelativeSpecifier('foo.tsx')).toBe('./foo.tsx')
    })
  })

  describe('stripDirPrefix function', () => {
    it('should strip the prefix at a segment boundary', () => {
      expect(stripDirPrefix('/pages/about/user.tsx', '/pages')).toBe(
        '/about/user.tsx'
      )
    })

    it('should not truncate a directory name that merely starts with the prefix', () => {
      // 子串替换会得到 `-old/user`，段边界匹配必须原样返回
      expect(stripDirPrefix('/pages-old/user', '/pages')).toBe(
        '/pages-old/user'
      )
    })

    it('should tolerate a trailing slash in the prefix', () => {
      expect(stripDirPrefix('/pages/about', '/pages/')).toBe('/about')
    })

    it('should return empty string when target equals prefix', () => {
      expect(stripDirPrefix('/pages', '/pages')).toBe('')
    })

    it('should leave the target untouched for an empty or root prefix', () => {
      expect(stripDirPrefix('/pages/about', '')).toBe('/pages/about')
      expect(stripDirPrefix('/pages/about', '/')).toBe('/pages/about')
    })

    it('should leave the target untouched when it is not under the prefix', () => {
      expect(stripDirPrefix('src/views/about.vue', '/pages')).toBe(
        'src/views/about.vue'
      )
    })
  })

  describe('replaceBasename function', () => {
    it('should replace the whole basename', () => {
      expect(
        replaceBasename(
          'src/pages/about/index.ts',
          'index.ts',
          'index.config.ts'
        )
      ).toBe('src/pages/about/index.config.ts')
    })

    it('should not touch an occurrence outside the basename', () => {
      // 目录名本身含 `index.ts` 时，子串替换会改错位置
      expect(
        replaceBasename(
          '/src/pages/myindex.ts/list.tsx',
          'index.ts',
          'index.config.ts'
        )
      ).toBe('/src/pages/myindex.ts/list.tsx')
    })

    it('should return the original path when the basename differs', () => {
      expect(
        replaceBasename('src/pages/about.tsx', 'index.tsx', 'index.ts')
      ).toBe('src/pages/about.tsx')
    })

    it('should drop the file segment when the target name is empty', () => {
      expect(
        replaceBasename('/pages/about/index.config.ts', 'index.config.ts', '')
      ).toBe('/pages/about')
      expect(replaceBasename('/index.config.ts', 'index.config.ts', '')).toBe(
        '/'
      )
    })

    it('should handle a bare file name without directories', () => {
      expect(replaceBasename('index.vue', 'index.vue', 'index.ts')).toBe(
        'index.ts'
      )
    })
  })
})

/**
 * 契约测试：路径处理文件不得使用「子串替换」
 * @description P1-7 立下的规矩（按路径段边界处理）当时只修了被举报的那一处，
 *              同类写法在 route-paths / framework-adapters 里还留着 5 处。
 *              这里把「不得用 String#replace(子串) 处理路径」钉成禁止项 ——
 *              需要改文件名或剥目录前缀时，改用 stripDirPrefix / replaceBasename。
 */
describe('契约：路径处理不使用子串替换', () => {
  const srcDir = fileURLToPath(new URL('../../../plugin/src', import.meta.url))
  const pathHandlingFiles = [
    'core/route-paths.ts',
    'core/framework-adapters.ts',
    'utils/files.ts'
  ]

  const isCommentLine = (line: string): boolean => {
    const trimmed = line.trim()
    return (
      trimmed.startsWith('//') ||
      trimmed.startsWith('*') ||
      trimmed.startsWith('/*')
    )
  }

  it('这些文件里不得出现实参非正则的 replace / replaceAll', () => {
    let scannedLines = 0
    const offenders: string[] = []

    for (const rel of pathHandlingFiles) {
      const full = path.join(srcDir, rel)
      expect(fs.existsSync(full), `${rel} 不存在，契约测试会失去判别力`).toBe(
        true
      )
      const lines = fs.readFileSync(full, 'utf-8').split('\n')
      scannedLines += lines.length
      lines.forEach((line, index) => {
        if (isCommentLine(line)) return
        // 正则字面量（以 `/` 开头）是允许的；标识符、字符串与模板字面量都算子串替换
        if (/\.replace(?:All)?\(\s*[^/\s]/.test(line)) {
          offenders.push(`${rel}:${index + 1}: ${line.trim()}`)
        }
      })
    }

    // 防空集：确认真的扫到了源码，而不是路径写错导致「空 offenders 永远通过」
    expect(scannedLines).toBeGreaterThan(200)
    expect(offenders).toEqual([])
  })
})
