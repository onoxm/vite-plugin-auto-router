import { describe, expect, it } from 'vitest'
import {
  generateComponentName,
  generateUniqueComponentName,
  hasDuplicateProperty,
  minifyFunctionSource,
  replaceBracketsWithColon
} from '../../plugin/src/utils'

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
    it('should detect duplicate zero values', () => {
      const items = [{ n: 0 }, { n: 1 }, { n: 0 }]
      expect(hasDuplicateProperty(items, 'n')).toBe(true)
    })
  })

  describe('integration with path-based duplicates (routes)', () => {
    it('should not flag unique route paths', () => {
      const routes = [{ path: '/' }, { path: '/about' }, { path: '/user' }]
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
  })

  describe('set mutation behavior', () => {
    it('should only add original name on first call (caller-managed set)', () => {
      const names = new Set<string>()
      const r1 = generateUniqueComponentName('Home', names)
      expect(r1).toBe('Home')
      expect(names.has('Home')).toBe(true)
      expect(names.size).toBe(1)

      const r2 = generateUniqueComponentName('Home', names)
      expect(r2).toBe('Home_1')
      expect(names.has('Home_1')).toBe(false)
      expect(names.size).toBe(1)
    })
  })
})

// ============================================================================
// minifyFunctionSource —— 函数源码压缩（特殊字符场景）
// ============================================================================

describe('utils/minifyFunctionSource - 特殊字符场景', () => {
  describe('字符串字面量中的特殊字符', () => {
    it('应该正确处理单引号字符串中的分号和括号', () => {
      const input = `function () {
  const msg = 'hello; world'
  return msg
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain("const msg = 'hello; world';")
      expect(output).toContain('return msg;')
      expect(output).not.toContain('\n')
    })

    it('应该正确处理双引号字符串中的花括号', () => {
      const input = `function () {
  const template = "if (x) { return true }"
  return template
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('const template = "if (x) { return true }";')
      expect(output).toContain('return template;')
      expect(output).not.toContain('\n')
    })

    it('应该正确处理反引号模板字符串', () => {
      const input = `function (name) {
  const greeting = \`hello, \${name}!\`
  return greeting
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('const greeting = `hello, ${name}!`;')
      expect(output).toContain('return greeting;')
      expect(output).not.toContain('\n')
    })

    it('应该正确处理字符串中的转义字符', () => {
      const input = `function () {
  const path = 'C:\\\\Users\\\\test'
  const quote = "she said \\"hello\\""
  return path + quote
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain("const path = 'C:\\\\Users\\\\test';")
      expect(output).toContain('const quote = "she said \\"hello\\"";')
      expect(output).toContain('return path + quote;')
      expect(output).not.toContain('\n')
    })
  })

  describe('花括号类型识别（对象字面量 vs 控制流）', () => {
    it('应该正确识别 if 语句后的控制流块', () => {
      const input = `function (x) {
  if (x > 0) {
    return 'positive'
  }
  return 'other'
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('if (x > 0) {')
      expect(output).toContain("return 'positive';")
      expect(output).toContain("return 'other';")
      expect(output).not.toContain('\n')
    })

    it('应该正确识别 for 循环的控制流块', () => {
      const input = `function () {
  let sum = 0
  for (let i = 0; i < 10; i++) {
    sum += i
  }
  return sum
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('for (let i = 0; i < 10; i++) {')
      expect(output).toContain('sum += i;')
      expect(output).toContain('return sum;')
      expect(output).not.toContain('\n')
    })

    it('应该正确识别嵌套对象字面量', () => {
      const input = `function () {
  const config = {
    enabled: true,
    timeout: 3000
  }
  return config
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('const config = {')
      expect(output).toContain('enabled: true,')
      expect(output).toContain('timeout: 3000')
      expect(output).toContain('return config;')
      expect(output).not.toContain('\n')
    })

    it('应该正确识别对象字面量后跟语句', () => {
      const input = `function () {
  const data = { a: 1, b: 2 }
  const sum = data.a + data.b
  return sum
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('const data = { a: 1, b: 2 };')
      expect(output).toContain('const sum = data.a + data.b;')
      expect(output).toContain('return sum;')
      expect(output).not.toContain('\n')
    })

    it('应该正确识别 switch 语句块', () => {
      const input = `function (x) {
  switch (x) {
    case 1: return 'one'
    default: return 'other'
  }
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('switch (x) {')
      expect(output).toContain("case 1: return 'one'")
      expect(output).not.toContain('\n')
    })
  })

  describe('嵌套箭头函数', () => {
    it('应该正确处理嵌套箭头函数体', () => {
      const input = `function () {
  const double = (x) => {
    return x * 2
  }
  return double(5)
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('const double = (x) => { return x * 2; };')
      expect(output).toContain('return double(5);')
      expect(output).not.toContain('\n')
    })

    it('应该正确处理 async 箭头函数嵌套', () => {
      const input = `async function () {
  const fetchData = async () => {
    const res = await fetch('/api')
    return res.json()
  }
  return await fetchData()
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('const fetchData = async () => {')
      expect(output).toContain("const res = await fetch('/api');")
      expect(output).toContain('return res.json();')
      expect(output).toContain('return await fetchData();')
      expect(output).not.toContain('\n')
    })
  })

  describe('边界和边缘场景', () => {
    it('应该正确处理空函数体', () => {
      const input = `function () { }`
      const output = minifyFunctionSource(input)
      expect(output).toBe('function () {}')
    })

    it('应该正确处理只有一行语句的函数', () => {
      const input = `function () {
  return 42
}`
      const output = minifyFunctionSource(input)
      expect(output).toBe('function () { return 42; }')
    })

    it('应该正确处理表达式体箭头函数（不补分号）', () => {
      const input = `async ({ params }) => await { params }`
      const output = minifyFunctionSource(input)
      expect(output).toBe('async ({ params }) => await { params }')
    })

    it('应该正确处理 try/catch/finally 嵌套', () => {
      const input = `function () {
  try {
    const data = fetch('/api')
    return { data }
  } catch (e) {
    console.error(e)
    return { error: true }
  }
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('try {')
      expect(output).toContain("const data = fetch('/api');")
      expect(output).toContain('return { data };')
      expect(output).toContain('} catch (e) {')
      expect(output).toContain('console.error(e);')
      expect(output).toContain('return { error: true };')
      expect(output).not.toContain('\n')
    })

    it('应该正确处理包含花括号的字符串', () => {
      const input = `function () {
  const code = "function() { return 1 }"
  return code
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('const code = "function() { return 1 }";')
      expect(output).toContain('return code;')
      expect(output).not.toContain('\n')
    })

    it('应该正确处理数组字面量内的对象', () => {
      const input = `function () {
  const items = [
    { id: 1, name: 'a' },
    { id: 2, name: 'b' }
  ]
  return items
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain("const items = [ { id: 1, name: 'a' },")
      expect(output).toContain('return items;')
      expect(output).not.toContain('\n')
    })

    it('应该正确处理函数参数中的括号', () => {
      const input = `function (config) {
  const result = processConfig(config, {
    strict: true
  })
  return result
}`
      const output = minifyFunctionSource(input)
      expect(output).toContain('const result = processConfig(config, {')
      expect(output).toContain('strict: true')
      expect(output).toContain('});')
      expect(output).toContain('return result;')
      expect(output).not.toContain('\n')
    })
  })
})
