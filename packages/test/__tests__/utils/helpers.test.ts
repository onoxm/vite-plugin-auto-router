import { describe, expect, it } from 'vitest'
import { minifyFunctionSource } from '../../../plugin/src/utils/minify-function'
// formatFunction 已随 P7-6 合并到 core/scanner（那里才有 replaceVariableReferences）
import { formatFunction } from '../../../plugin/src/core/scanner'
import {
  generateComponentName,
  generateUniqueComponentName,
  findDuplicateProperty,
  replaceBracketsWithColon
} from '../../../plugin/src/utils/helpers'

describe('utils/helpers', () => {
  describe('generateComponentName function', () => {
    it('should generate component name from simple path', () => {
      expect(generateComponentName('pages/index.tsx')).toBe('Pages')
    })

    it('should handle nested paths', () => {
      expect(generateComponentName('pages/user/profile.tsx')).toBe(
        'PagesUserProfile'
      )
    })

    it('should handle index files', () => {
      expect(generateComponentName('pages/user/index.tsx')).toBe('PagesUser')
    })

    it('should handle leading digit in path segment', () => {
      expect(generateComponentName('pages/1test/index.tsx')).toBe('Pages1test')
    })

    it('should handle special characters in path', () => {
      expect(generateComponentName('pages/my-page/index.tsx')).toBe(
        'PagesMyPage'
      )
    })

    it('should strip src prefix from path', () => {
      expect(generateComponentName('src/pages/index.tsx')).toBe('Pages')
    })

    it('should strip src prefix from nested paths', () => {
      expect(generateComponentName('src/pages/user/profile.tsx')).toBe(
        'PagesUserProfile'
      )
    })

    it('should strip src prefix and handle index files', () => {
      expect(generateComponentName('src/pages/user/index.tsx')).toBe(
        'PagesUser'
      )
    })
  })

  describe('generateUniqueComponentName function', () => {
    it('should return base name if not in set', () => {
      const names = new Set<string>()
      expect(generateUniqueComponentName('Home', names)).toBe('Home')
      expect(names.has('Home')).toBe(true)
    })

    it('should add counter suffix if base name exists', () => {
      const names = new Set(['Home'])
      expect(generateUniqueComponentName('Home', names)).toBe('Home_1')
    })

    it('should increment counter if multiple duplicates exist', () => {
      const names = new Set(['Home', 'Home_1', 'Home_2'])
      expect(generateUniqueComponentName('Home', names)).toBe('Home_3')
    })
  })

  describe('findDuplicateProperty function', () => {
    it('should return the duplicated value with every matching item', () => {
      const items = [
        { path: '/home', name: 'Home' },
        { path: '/about', name: 'About' },
        { path: '/home', name: 'Home2' }
      ]
      const conflict = findDuplicateProperty(items, 'path')
      expect(conflict?.value).toBe('/home')
      // 命中项要能支撑「报错可定位」：两个来源都必须被带出来
      expect(conflict?.items.map(item => item.name)).toEqual(['Home', 'Home2'])
    })

    it('should return null when no duplicate property exists', () => {
      const items = [
        { path: '/home', name: 'Home' },
        { path: '/about', name: 'About' }
      ]
      expect(findDuplicateProperty(items, 'path')).toBeNull()
    })

    it('should return null for empty array', () => {
      expect(findDuplicateProperty<{ path: string }>([], 'path')).toBeNull()
    })

    it('should report the earliest conflicting value in encounter order', () => {
      const items = [
        { path: '/a', name: 'A' },
        { path: '/b', name: 'B' },
        { path: '/b', name: 'B2' },
        { path: '/a', name: 'A2' }
      ]
      // '/a' 先出现且也有重复，报它才是「最早被撞上」的那条路径
      expect(findDuplicateProperty(items, 'path')?.value).toBe('/a')
    })
  })

  describe('replaceBracketsWithColon function', () => {
    it('should replace brackets with colon prefix', () => {
      expect(replaceBracketsWithColon('/user/[id]')).toBe('/user/:id')
    })

    it('should handle multiple bracket segments', () => {
      expect(replaceBracketsWithColon('/user/[id]/post/[postId]')).toBe(
        '/user/:id/post/:postId'
      )
    })

    it('should handle paths without brackets', () => {
      expect(replaceBracketsWithColon('/user/profile')).toBe('/user/profile')
    })

    it('should handle empty string', () => {
      expect(replaceBracketsWithColon('')).toBe('')
    })
  })

  describe('minifyFunctionSource function', () => {
    it('should minify a simple block body function', () => {
      const input = `function () {
  const a = 1
  return a
}`
      const result = minifyFunctionSource(input)
      expect(result).toContain('const a = 1')
      expect(result).toContain('return a')
      expect(result).not.toContain('\n')
    })

    it('should handle arrow function expression body', () => {
      const input = `async ({ params }) => await { params }`
      const result = minifyFunctionSource(input)
      expect(result).toBe('async ({ params }) => await { params }')
    })

    it('should handle nested arrow functions', () => {
      const input = `async function () {
  const abc = () => { myAction(); }
  return abc();
}`
      const result = minifyFunctionSource(input)
      expect(result).toContain('() => { myAction(); }')
      expect(result).not.toContain('\n')
    })
  })

  describe('formatFunction function', () => {
    it('should handle empty config object', () => {
      const cached = new Map<string, string>()
      const result = formatFunction('test', {}, cached)
      expect(result).toBeDefined()
      expect(Object.keys(result).length).toBe(0)
    })

    it('should handle config with literal values', () => {
      const cached = new Map<string, string>()
      const config = {
        title: 'My Page',
        priority: 1,
        enabled: true
      }
      const result = formatFunction('test', config, cached)
      expect(result.title).toBe('My Page')
      expect(result.priority).toBe(1)
      expect(result.enabled).toBe(true)
    })

    it('should replace function values with keys and cache source', () => {
      const cached = new Map<string, string>()
      const config = {
        action: async function () {
          return 1
        }
      }
      const result = formatFunction('test', config, cached)
      expect(result.action).toBe('test-action')
      expect(cached.has('test-action')).toBe(true)
      const cachedSource = cached.get('test-action')
      expect(typeof cachedSource).toBe('string')
      expect(cachedSource!.length).toBeGreaterThan(0)
    })
  })
})
