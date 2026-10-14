/**
 * parser 单元测试（轻量解析器版本，无 babel 依赖）
 * @description 覆盖配置文件解析的 6+ 边界场景，含复杂 async 函数
 */

import { describe, expect, it } from 'vitest'
import {
  hasDefaultExportInContent,
  parseConfigContent,
  parseObjectExpression
} from '../../../plugin/src/parser'

function expectResult(
  result: { value: Record<string, unknown> } | null
): Record<string, unknown> {
  expect(result).not.toBeNull()
  return result!.value
}

function isCodeFragment(v: unknown): v is { __code: true; source: string } {
  return (
    typeof v === 'object' &&
    v !== null &&
    (v as { __code?: unknown }).__code === true
  )
}

function unwrap(v: unknown): string {
  if (isCodeFragment(v)) return v.source
  if (typeof v === 'string') return v
  return ''
}

describe('parser/index - 场景 1：纯对象字面量', () => {
  it('解析基础字符串属性', () => {
    const src = `export default { name: 'home' }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home' })
  })

  it('解析多个属性', () => {
    const src = `export default { type: 'wrap', name: 'home' }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ type: 'wrap', name: 'home' })
  })

  it('使用双引号字符串', () => {
    const src = `export default { name: "home" }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home' })
  })

  it('带分号结尾', () => {
    const src = `export default { name: 'home' };`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home' })
  })

  it('空对象', () => {
    const src = `export default {}`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({})
  })

  it('parseObjectExpression 直接解析', () => {
    const result = parseObjectExpression(`{ name: 'home' }`)
    expect(result).toEqual({ name: 'home' })
  })

  it('带括号包裹的对象', () => {
    const result = parseObjectExpression(`({ name: 'home' })`)
    expect(result).toEqual({ name: 'home' })
  })
})

describe('parser/index - 场景 2：defineConfig 函数调用包装', () => {
  it('defineConfig({ name: "home" })', () => {
    const src = `import { defineConfig } from '@/router/autoRouter'
export default defineConfig({
  name: 'home'
})`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home' })
  })

  it('defineConfig 带 import 但未使用 defineConfig 返回', () => {
    const src = `export default defineConfig({ type: 'wrap' })`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ type: 'wrap' })
  })

  it('任意包装函数名（非 defineConfig）', () => {
    const src = `export default createRouter({ path: '/home' })`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ path: '/home' })
  })

  it('defineConfig 无参数', () => {
    const src = `export default defineConfig()`
    const result = parseConfigContent(src)
    expect(result === null || Object.keys(result).length === 0).toBe(true)
  })

  it('defineConfig 第一个参数是对象', () => {
    const src = `export default defineConfig({ name: 'home' }, extraArgs)`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home' })
  })
})

describe('parser/index - 场景 3：包含箭头函数属性', () => {
  it('单行箭头函数（返回对象字面量）', () => {
    const src = `export default { loader: ({ params }) => ({ params }) }`
    const result = expectResult(parseConfigContent(src))
    expect(isCodeFragment(result.loader)).toBe(true)
    expect(unwrap(result.loader)).toContain('params')
  })

  it('多行箭头函数（带块体）', () => {
    const src = `export default {
  loader: ({ params }) => {
    return { params }
  }
}`
    const result = expectResult(parseConfigContent(src))
    expect(isCodeFragment(result.loader)).toBe(true)
    expect(unwrap(result.loader)).toContain('return')
  })

  it('普通函数表达式', () => {
    const src = `export default {
  loader: function({ params }) {
    return { params }
  }
}`
    const result = expectResult(parseConfigContent(src))
    expect(isCodeFragment(result.loader)).toBe(true)
    expect(unwrap(result.loader)).toContain('function')
  })

  it('defineConfig + 箭头函数属性', () => {
    const src = `export default defineConfig({
  loader: ({ params }) => {
    return { params }
  }
})`
    const result = expectResult(parseConfigContent(src))
    expect(isCodeFragment(result.loader)).toBe(true)
    expect(unwrap(result.loader)).toContain('return')
  })

  it('async 函数属性', () => {
    const src = `export default {
  loader: async ({ params }) => {
    const data = await fetchData(params)
    return data
  }
}`
    const result = expectResult(parseConfigContent(src))
    expect(isCodeFragment(result.loader)).toBe(true)
    expect(unwrap(result.loader)).toContain('async')
    expect(unwrap(result.loader)).toContain('await')
  })
})

describe('parser/index - 场景 4：嵌套对象与 meta 复杂结构', () => {
  it('两层嵌套对象', () => {
    const src = `export default {
  meta: { title: 'Home Page', requiresAuth: true }
}`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({
      meta: { title: 'Home Page', requiresAuth: true }
    })
  })

  it('三层嵌套对象', () => {
    const src = `export default {
  meta: {
    title: 'Home',
    layout: { header: true, footer: false }
  }
}`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({
      meta: { title: 'Home', layout: { header: true, footer: false } }
    })
  })

  it('数字、布尔、null、负数混合', () => {
    const src = `export default { count: 42, flag: true, nothing: null, neg: -1 }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({
      count: 42,
      flag: true,
      nothing: null,
      neg: -1
    })
  })

  it('数组属性', () => {
    const src = `export default { roles: ['admin', 'user'] }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ roles: ['admin', 'user'] })
  })

  it('数组包含对象', () => {
    const src = `export default { items: [{ id: 1, name: 'a' }, { id: 2, name: 'b' }] }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({
      items: [
        { id: 1, name: 'a' },
        { id: 2, name: 'b' }
      ]
    })
  })

  it('字符串键名（带引号）', () => {
    const src = `export default { 'path': '/home', "name": "home" }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ path: '/home', name: 'home' })
  })

  it('数字键名', () => {
    const src = `export default { 0: 'zero', 1: 'one' }`
    const result = expectResult(parseConfigContent(src))
    expect(result['0']).toBe('zero')
    expect(result['1']).toBe('one')
  })
})

describe('parser/index - 场景 5：模板字符串与复杂表达式', () => {
  it('模板字符串路径（含 ${} 插值）', () => {
    const src = 'export default { path: `/user/${id}` }'
    const result = expectResult(parseConfigContent(src))
    expect(isCodeFragment(result.path)).toBe(true)
    expect(unwrap(result.path)).toContain('user')
  })

  it('标识符作为值（变量引用）', () => {
    const src = `export default { version: VERSION_NUMBER }`
    const result = expectResult(parseConfigContent(src))
    expect(isCodeFragment(result.version)).toBe(true)
    expect(unwrap(result.version)).toContain('VERSION_NUMBER')
  })

  it('成员表达式', () => {
    const src = `export default { title: config.title }`
    const result = expectResult(parseConfigContent(src))
    expect(isCodeFragment(result.title)).toBe(true)
    expect(unwrap(result.title)).toContain('config.title')
  })

  it('字符串内的转义字符', () => {
    const src = `export default { text: 'a\\nb\\'c' }`
    const result = expectResult(parseConfigContent(src))
    expect(result.text).toBe(`a\nb'c`)
  })
})

describe('parser/index - 场景 6：变量追踪 — export default foo', () => {
  it('追踪顶层 const 变量', () => {
    const src = `const config = { name: 'home', type: 'page' }
export default config`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home', type: 'page' })
  })

  it('追踪顶层 let 变量', () => {
    const src = `let config = { path: '/a' }
export default config`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ path: '/a' })
  })

  it('追踪被 defineConfig 包装的变量', () => {
    const src = `const base = { type: 'page' }
export default defineConfig(base)`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ type: 'page' })
  })

  it('const + defineConfig 链式包装', () => {
    const src = `const config = defineConfig({ name: 'home' })
export default config`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home' })
  })
})

describe('parser/index - 场景 6b：export { name as default } 语法', () => {
  it('追踪 const 变量并解析对象字面量', () => {
    const src = `const config = { name: 'home', type: 'page' }
export { config as default }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home', type: 'page' })
  })

  it('追踪 defineConfig 包装的变量', () => {
    const src = `const config = defineConfig({ name: 'home' })
export { config as default }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home' })
  })

  it('变量声明与 export 之间有其他语句时仍能解析', () => {
    const src = `const config = { path: '/a' }
const other = 1
export { config as default }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ path: '/a' })
  })
})

describe('parser/index - 场景 7：箭头函数导出', () => {
  it('箭头函数返回对象字面量', () => {
    const src = `export default () => ({ name: 'home' })`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home' })
  })

  it('箭头函数块体内 return 对象', () => {
    const src = `export default () => {
  return { name: 'home' }
}`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home' })
  })
})

describe('parser/index - 场景 8：多行配置（旧正则方案会截断）', () => {
  it('多行 defineConfig + 多行箭头函数', () => {
    const src = `import { defineConfig } from '@/router/autoRouter'

export default defineConfig({
  loader: ({ params }) => {
    return { params }
  },
  action: ({ request }) => {
    return handleForm(request)
  }
})`
    const result = expectResult(parseConfigContent(src))
    expect(isCodeFragment(result.loader)).toBe(true)
    expect(isCodeFragment(result.action)).toBe(true)
    expect(unwrap(result.loader)).toContain('return')
    expect(unwrap(result.action)).toContain('handleForm')
  })

  it('多行纯对象字面量', () => {
    const src = `export default {
  name: 'home',
  type: 'page',
  meta: {
    title: 'Home Page',
    requiresAuth: true,
    icon: '🏠'
  }
}`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({
      name: 'home',
      type: 'page',
      meta: { title: 'Home Page', requiresAuth: true, icon: '🏠' }
    })
  })

  it('多行带 import + const 中间变量', () => {
    const src = `import { baseConfig } from './base'
const extra = { type: 'wrap' }
export default {
  name: 'home'
}`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home' })
  })
})

describe('parser/index - 场景 9：注释干扰保护', () => {
  it('行首有注释掉的 export default', () => {
    const src = `// export default { name: 'old' }
export default { name: 'new' }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'new' })
  })

  it('块注释中的 export default', () => {
    const src = `/* export default { name: 'wrong' } */
export default { name: 'right' }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'right' })
  })

  it('字符串中的 "export default"', () => {
    const src = `const description = 'export default is a keyword';
export default { name: 'real' }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'real' })
  })

  it('属性值中的 export default 字符串', () => {
    const src = `export default { text: 'export default something' }`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ text: 'export default something' })
  })

  it('对象内部的注释', () => {
    const src = `export default {
  // 这是一个属性
  name: 'home',
  /* 块注释 */
  type: 'page'
}`
    const result = expectResult(parseConfigContent(src))
    expect(result).toEqual({ name: 'home', type: 'page' })
  })
})

describe('parser/index - 场景 10：hasDefaultExportInContent 精确检测', () => {
  it('检测标准 export default', () => {
    expect(hasDefaultExportInContent(`export default { name: 'home' }`)).toBe(
      true
    )
  })

  it('检测 defineConfig 包装', () => {
    expect(
      hasDefaultExportInContent(`export default defineConfig({ name: 'home' })`)
    ).toBe(true)
  })

  it('检测箭头函数', () => {
    expect(
      hasDefaultExportInContent(`export default () => ({ name: 'x' })`)
    ).toBe(true)
  })

  it('忽略注释中的 export default', () => {
    expect(
      hasDefaultExportInContent(`// export default { name: 'home' }`)
    ).toBe(false)
  })

  it('忽略字符串中的 export default', () => {
    expect(hasDefaultExportInContent(`const s = 'export default {}'`)).toBe(
      false
    )
  })

  it('忽略纯命名导出', () => {
    expect(
      hasDefaultExportInContent(`export const config = { name: 'home' }`)
    ).toBe(false)
  })

  // 回归：正则字面量里的引号不是字符串定界符。把 `"` 当定界符会让扫描器从第 3 个引号
  // 起吞掉后续代码，`export default` 落在「字符串」里 → 组件被判定为无默认导出 → 页面被跳过
  it('正则字面量里的引号不吞掉后续 export default', () => {
    const content = `const RE = /(?:from|import)\\s*"(\\/[^"]+)"/g

export default function Page() {
  return <div>page</div>
}`
    expect(hasDefaultExportInContent(content)).toBe(true)
  })

  it('正则字面量里的引号不吞掉 export { x as default }', () => {
    const content = `const RE = /(?:from|import)\\s*"(\\/[^"]+)"/g
const x = { name: 'home' }
export { x as default }`
    expect(hasDefaultExportInContent(content)).toBe(true)
  })

  it('除号不误判为正则字面量的开始', () => {
    expect(
      hasDefaultExportInContent(`const half = total / 2
export default { name: 'home' }`)
    ).toBe(true)
  })

  it('检测 export { x as default } 语法', () => {
    expect(
      hasDefaultExportInContent(`const x = { name: 'home' }
export { x as default }`)
    ).toBe(true)
  })

  it('空字符串不报错', () => {
    expect(hasDefaultExportInContent('')).toBe(false)
  })
})

describe('parser/index - 场景 11：无法解析的场景 — 稳健性', () => {
  it('空字符串返回 null', () => {
    const result = parseConfigContent('')
    expect(result === null).toBe(true)
  })

  it('仅 import 语句', () => {
    const result = parseConfigContent(`import x from './module'`)
    expect(result).toBe(null)
  })

  it('完全乱码的 JS', () => {
    const result = parseConfigContent('this is not javascript at all')
    expect(result).toBe(null)
  })

  it('export default 指向无法静态解析的函数调用', () => {
    const src = `export default someFunction()`
    const result = parseConfigContent(src)
    expect(result).toBe(null)
  })
})

describe('parser/index - 场景 12：async 函数复杂场景（调试）', () => {
  it('should parse async function action with nested arrow', () => {
    const src = `export default {
  action: async function () {
    const abc = () => {}
    return abc()
  },
  loader: async ({ params }) => await { params }
}`
    const result = parseConfigContent(src)
    const action = unwrap(result!.value!.action)
    const loader = unwrap(result!.value!.loader)

    expect(action).toContain('const abc = () => {};')
    expect(action).toContain('return abc();')
    expect(action).not.toContain('\n')

    expect(loader).toMatch(/await\s*\{\s*params\s*\}/)
    expect(loader).not.toContain(';')
  })

  it('should parse simple async arrow with object return', () => {
    const src = `export default {
  loader: async ({ params }) => await { params }
}`
    const result = parseConfigContent(src)
    const loader = unwrap(result!.value!.loader)
    expect(loader).toBe('async ({ params }) => await { params }')
  })
})

/**
 * 回归：`readAnyExpression` 曾把正则字面量里的 `,` 当成表达式终止符，
 * 箭头函数体的取值被截断后，正则剩下的部分会被对象解析器当成下一个属性。
 */
describe('parser/index - 场景 13：箭头函数体里的正则字面量', () => {
  it('正则里的逗号不截断箭头函数体', () => {
    const src = `export default {
  loader: async () => await /a,b/
}`
    const result = expectResult(parseConfigContent(src))
    expect(unwrap(result.loader)).toContain('/a,b/')
  })

  it('对照：普通除法仍按表达式读到底，未被误判为正则', () => {
    const src = `export default {
  loader: async () => await { ratio: total / 2 }
}`
    const result = expectResult(parseConfigContent(src))
    expect(unwrap(result.loader)).toContain('total / 2')
  })
})

/**
 * 正则字面量作为配置值：`parseAnyValue` 原先没有这一分支，整个配置对象会因此解析失败，
 * 且失败是静默的（`parseConfigContent` 返回 null → 该 config 被丢弃、连 warning 都没有）。
 */
describe('parser/index - 场景 14：正则字面量作为配置值', () => {
  it('正则字面量（含引号与花括号）原样作为源码片段输出', () => {
    const src = `export default { name: 'home', pattern: /[{]"/g }`
    const result = expectResult(parseConfigContent(src))
    expect(unwrap(result.pattern)).toBe('/[{]"/g')
  })

  it('箭头表达式体直接是正则（`=> /re/`）不被截断', () => {
    const src = `export default { name: 'home', loader: async () => /a"/.test(x) }`
    const result = expectResult(parseConfigContent(src))
    expect(unwrap(result.loader)).toContain('/a"/')
  })
})
