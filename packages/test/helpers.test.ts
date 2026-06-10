import { describe, expect, it } from 'vitest'
import {
  generateComponentName,
  generateUniqueComponentName,
  hasDuplicateProperty,
  replaceBracketsWithColon
} from '../plugin/src/utils'

// ============================================================================
// replaceBracketsWithColon —— [param] → :param 转换
// ============================================================================

describe('utils/replaceBracketsWithColon', () => {
  describe('basic conversion', () => {
    it('should convert single bracket parameter', () => {
      expect(replaceBracketsWithColon('/user/[id]')).toBe('/user/:id')
    })

    it('should convert multiple bracket parameters', () => {
      expect(replaceBracketsWithColon('/user/[id]/post/[postId]')).toBe(
        '/user/:id/post/:postId'
      )
    })

    it('should handle nested brackets (single char)', () => {
      expect(replaceBracketsWithColon('/api/[v]')).toBe('/api/:v')
    })
  })

  describe('no brackets', () => {
    it('should return path unchanged when no brackets', () => {
      expect(replaceBracketsWithColon('/user/profile')).toBe('/user/profile')
    })

    it('should handle empty string', () => {
      expect(replaceBracketsWithColon('')).toBe('')
    })

    it('should handle root path', () => {
      expect(replaceBracketsWithColon('/')).toBe('/')
    })

    it('should handle plain text without slashes', () => {
      expect(replaceBracketsWithColon('homepage')).toBe('homepage')
    })
  })

  describe('edge cases with brackets', () => {
    it('should handle bracket at the start', () => {
      expect(replaceBracketsWithColon('[lang]/home')).toBe(':lang/home')
    })

    it('should handle brackets at root level', () => {
      expect(replaceBracketsWithColon('/[dynamic]')).toBe('/:dynamic')
    })

    it('should handle consecutive brackets', () => {
      expect(replaceBracketsWithColon('/[a][b]')).toBe('/:a:b')
    })

    it('should handle bracket in the middle of a segment', () => {
      expect(replaceBracketsWithColon('/prefix-[id]-suffix')).toBe(
        '/prefix-:id-suffix'
      )
    })

    it('should handle bracket with underscore param name', () => {
      expect(replaceBracketsWithColon('/user/[user_id]')).toBe('/user/:user_id')
    })

    it('should handle bracket with hyphen param name', () => {
      expect(replaceBracketsWithColon('/category/[cat-id]')).toBe(
        '/category/:cat-id'
      )
    })

    it('should handle bracket with numeric param name', () => {
      expect(replaceBracketsWithColon('/version/[v1]')).toBe('/version/:v1')
    })
  })

  describe('unclosed/unmatched brackets (literal characters)', () => {
    it('should handle standalone opening bracket', () => {
      // [ 后面没有 ] 时保持原样（由 regex [^\]]+ 贪婪匹配决定）
      const result = replaceBracketsWithColon('/[unclosed')
      // 不匹配，保持原样
      expect(result).toBe('/[unclosed')
    })

    it('should handle standalone closing bracket', () => {
      expect(replaceBracketsWithColon('/path]')).toBe('/path]')
    })

    it('should handle empty brackets', () => {
      expect(replaceBracketsWithColon('/path/[]')).toBe('/path/[]')
    })
  })

  describe('integration patterns (real-world router paths)', () => {
    it('should handle typical catch-all-like path', () => {
      expect(replaceBracketsWithColon('/files/[path]/view')).toBe(
        '/files/:path/view'
      )
    })

    it('should handle deeply nested dynamic paths', () => {
      expect(
        replaceBracketsWithColon('/org/[orgId]/repo/[repoId]/branch/[branchId]')
      ).toBe('/org/:orgId/repo/:repoId/branch/:branchId')
    })
  })
})

// ============================================================================
// hasDuplicateProperty —— 检查数组对象某属性是否有重复值
// ============================================================================

describe('utils/hasDuplicateProperty', () => {
  describe('duplicates detected', () => {
    it('should detect duplicate string values', () => {
      const items = [{ id: 'a' }, { id: 'b' }, { id: 'a' }]
      expect(hasDuplicateProperty(items, 'id')).toBe(true)
    })

    it('should detect duplicate numeric values', () => {
      const items = [{ code: 100 }, { code: 200 }, { code: 100 }]
      expect(hasDuplicateProperty(items, 'code')).toBe(true)
    })

    it('should detect consecutive duplicates', () => {
      const items = [{ name: 'x' }, { name: 'x' }, { name: 'y' }]
      expect(hasDuplicateProperty(items, 'name')).toBe(true)
    })
  })

  describe('no duplicates', () => {
    it('should return false for empty array', () => {
      expect(hasDuplicateProperty([], 'id')).toBe(false)
    })

    it('should return false for single item', () => {
      expect(hasDuplicateProperty([{ id: 'a' }], 'id')).toBe(false)
    })

    it('should return false when all values are unique', () => {
      const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
      expect(hasDuplicateProperty(items, 'id')).toBe(false)
    })
  })

  describe('edge cases with falsy values', () => {
    it('should detect duplicate empty strings', () => {
      const items = [{ val: '' }, { val: 'x' }, { val: '' }]
      expect(hasDuplicateProperty(items, 'val')).toBe(true)
    })

    it('should detect duplicate zero values', () => {
      const items = [{ n: 0 }, { n: 1 }, { n: 0 }]
      expect(hasDuplicateProperty(items, 'n')).toBe(true)
    })

    it('should treat undefined as a duplicate value', () => {
      const items = [{}, { id: 'a' }, {}]
      expect(hasDuplicateProperty(items, 'id' as any)).toBe(true)
    })
  })

  describe('integration with path-based duplicates (routes)', () => {
    it('should detect duplicate route paths', () => {
      const routes = [{ path: '/' }, { path: '/about' }, { path: '/' }]
      expect(hasDuplicateProperty(routes, 'path')).toBe(true)
    })

    it('should not flag unique route paths', () => {
      const routes = [{ path: '/' }, { path: '/about' }, { path: '/user' }]
      expect(hasDuplicateProperty(routes, 'path')).toBe(false)
    })

    it('should differentiate between /home and / (distinct strings)', () => {
      const routes = [{ path: '/' }, { path: '/home' }, { path: '/about' }]
      expect(hasDuplicateProperty(routes, 'path')).toBe(false)
    })
  })
})

// ============================================================================
// generateComponentName —— 从文件路径生成组件名
// ============================================================================

describe('utils/generateComponentName', () => {
  describe('basic React component paths', () => {
    it('should generate name from index component', () => {
      expect(generateComponentName('/src/pages/index.tsx')).toBe('SrcPages')
    })

    it('should generate name from named component file', () => {
      expect(generateComponentName('/src/pages/about.tsx')).toBe(
        'SrcPagesAbout'
      )
    })
  })

  describe('nested paths', () => {
    it('should handle deeply nested path', () => {
      expect(generateComponentName('/src/pages/user/detail.tsx')).toBe(
        'SrcPagesUserDetail'
      )
    })

    it('should handle nested index file', () => {
      expect(generateComponentName('/src/pages/user/index.tsx')).toBe(
        'SrcPagesUser'
      )
    })
  })

  describe('non-standard filenames', () => {
    it('should handle snake_case filenames', () => {
      expect(generateComponentName('/src/pages/user_detail.tsx')).toBe(
        'SrcPagesUserDetail'
      )
    })

    it('should handle kebab-case filenames', () => {
      expect(generateComponentName('/src/pages/user-detail.tsx')).toBe(
        'SrcPagesUserDetail'
      )
    })

    it('should handle numeric segments', () => {
      expect(generateComponentName('/src/pages/v1/home.tsx')).toBe(
        'SrcPagesV1Home'
      )
    })

    it('should handle file without extension', () => {
      expect(generateComponentName('/src/pages/home')).toBe('SrcPagesHome')
    })

    it('should handle jsx extension', () => {
      expect(generateComponentName('/src/pages/home.jsx')).toBe('SrcPagesHome')
    })
  })

  describe('Vue and other frameworks', () => {
    it('should handle .vue extension', () => {
      expect(generateComponentName('/src/views/about.vue')).toBe(
        'SrcViewsAbout'
      )
    })

    it('should handle .vue index file', () => {
      expect(generateComponentName('/src/views/user/index.vue')).toBe(
        'SrcViewsUser'
      )
    })
  })

  describe('special characters handling', () => {
    it('should handle path starting with dots (relative)', () => {
      expect(generateComponentName('./pages/home.tsx')).toBe('PagesHome')
    })

    it('should handle double-uppercase index file', () => {
      expect(generateComponentName('/src/pages/Index.tsx')).toBe('SrcPages')
    })

    it('should handle path with underscores and hyphens combined', () => {
      expect(generateComponentName('/src/app/my-page_v2/home.tsx')).toBe(
        'SrcAppMyPageV2Home'
      )
    })
  })

  describe('empty / degenerate cases', () => {
    it('should return default for empty string', () => {
      expect(generateComponentName('')).toBe('Component')
    })

    it('should handle root-level file', () => {
      expect(generateComponentName('app.tsx')).toBe('App')
    })
  })
})

// ============================================================================
// generateUniqueComponentName —— 基于已有名称集合生成唯一组件名
// ============================================================================

describe('utils/generateUniqueComponentName', () => {
  describe('no conflict — returns name unchanged', () => {
    it('should return original name when no conflict', () => {
      const names = new Set<string>(['Home', 'About'])
      expect(generateUniqueComponentName('User', names)).toBe('User')
      expect(names.has('User')).toBe(true)
    })

    it('should work with empty set', () => {
      const names = new Set<string>()
      expect(generateUniqueComponentName('Home', names)).toBe('Home')
      expect(names.size).toBe(1)
    })
  })

  describe('single conflict — appends _1', () => {
    it('should append _1 for first conflict', () => {
      const names = new Set<string>(['Home'])
      const result = generateUniqueComponentName('Home', names)
      expect(result).toBe('Home_1')
      // 注意：函数有冲突时只返回新名字，不自动加入 Set（调用方需自行 add）
      names.add(result)
      expect(names.has('Home_1')).toBe(true)
    })
  })

  describe('multiple conflicts — increments counter', () => {
    it('should find next available counter', () => {
      const names = new Set<string>(['Home', 'Home_1', 'Home_2'])
      const result = generateUniqueComponentName('Home', names)
      expect(result).toBe('Home_3')
    })

    it('should skip gaps in counter sequence', () => {
      const names = new Set<string>(['Home', 'Home_1', 'Home_3'])
      // _2 不存在，应该返回 Home_2
      expect(generateUniqueComponentName('Home', names)).toBe('Home_2')
    })

    it('should handle deeply nested counters', () => {
      const names = new Set<string>(['X', 'X_1', 'X_2', 'X_3', 'X_4'])
      expect(generateUniqueComponentName('X', names)).toBe('X_5')
    })
  })

  describe('set mutation behavior', () => {
    it('should only add original name on first call (caller-managed set)', () => {
      const names = new Set<string>()
      // 第一次：无冲突 → 函数会自动加入 Set
      const r1 = generateUniqueComponentName('Home', names)
      expect(r1).toBe('Home')
      expect(names.has('Home')).toBe(true)
      expect(names.size).toBe(1)

      // 第二次：有冲突 → 返回新名字但不自动加入 Set（调用方需自行 add）
      const r2 = generateUniqueComponentName('Home', names)
      expect(r2).toBe('Home_1')
      expect(names.has('Home_1')).toBe(false)
      expect(names.size).toBe(1)
    })

    it('should not alter unrelated entries', () => {
      const names = new Set<string>(['Home', 'About'])
      const beforeSize = names.size
      generateUniqueComponentName('Home', names)
      expect(names.has('About')).toBe(true)
      // 有冲突时函数不添加新条目，size 保持不变
      expect(names.size).toBe(beforeSize)
    })

    it('simulated caller-managed deduplication loop', () => {
      const names = new Set<string>()
      // 模拟调用方循环：拿到名字后自己 add
      for (let i = 0; i < 3; i++) {
        const name = generateUniqueComponentName('Home', names)
        names.add(name)
      }
      expect(names.has('Home')).toBe(true)
      expect(names.has('Home_1')).toBe(true)
      expect(names.has('Home_2')).toBe(true)
      expect(names.size).toBe(3)
    })
  })
})
