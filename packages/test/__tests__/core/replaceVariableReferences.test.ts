import { describe, expect, it } from 'vitest'
import { replaceVariableReferences } from '../../../plugin/src/core/scanner'

describe('replaceVariableReferences', () => {
  describe('对象简写语法 - 变量名与 key 相同', () => {
    it('应该将 { name } 转换为 { name: newName }', () => {
      const source = '{ name }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ name: libidconfigname }')
    })

    it('应该处理多个简写属性', () => {
      const source = '{ name, id, value }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ name: libidconfigname, id, value }')
    })

    it('应该处理混合写法', () => {
      const source = '{ id: 1, name, value: "test" }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ id: 1, name: libidconfigname, value: "test" }')
    })
  })

  describe('对象属性 - 变量名与 key 不同', () => {
    it('应该只替换值中的变量引用', () => {
      const source = '{ key: name }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ key: libidconfigname }')
    })

    it('应该处理多个属性', () => {
      const source = '{ id: id, name: name, value: value }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ id: id, name: libidconfigname, value: value }')
    })
  })

  describe('嵌套对象', () => {
    it('应该正确处理单层嵌套', () => {
      const source = '{ outer: { name } }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ outer: { name: libidconfigname } }')
    })

    it('应该正确处理多层嵌套', () => {
      const source = '{ a: { b: { name } } }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ a: { b: { name: libidconfigname } } }')
    })

    it('应该处理嵌套对象中的混合写法', () => {
      const source = '{ id: 1, nested: { name, value: 2 } }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe(
        '{ id: 1, nested: { name: libidconfigname, value: 2 } }'
      )
    })
  })

  describe('箭头函数与对象区分', () => {
    it('应该不将箭头函数体误认为对象', () => {
      const source = '() => { callback(name) }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('() => { callback(libidconfigname) }')
    })

    it('应该正确处理箭头函数返回对象的情况', () => {
      const source = '() => ({ name })'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('() => ({ name: libidconfigname })')
    })

    it('应该处理函数内的对象', () => {
      const source = 'function test() { return { name } }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe(
        'function test() { return { name: libidconfigname } }'
      )
    })
  })

  describe('字符串中的变量', () => {
    it('应该跳过双引号字符串中的变量', () => {
      const source = '{ key: "name" }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ key: "name" }')
    })

    it('应该跳过单引号字符串中的变量', () => {
      const source = "{ key: 'name' }"
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe("{ key: 'name' }")
    })

    it('应该跳过模板字符串中的变量', () => {
      const source = '{ key: `name` }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ key: `name` }')
    })

    it('应该跳过转义字符串', () => {
      const source = "{ key: 'test\\'name\\'' }"
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe("{ key: 'test\\'name\\'' }")
    })

    it('单字符变量名不应改写单引号字符串文本', () => {
      const source = "{ path: 'a/b/a' }"
      const result = replaceVariableReferences(source, 'a', 'liba')
      expect(result).toBe("{ path: 'a/b/a' }")
    })

    it('单字符变量名不应改写双引号字符串文本', () => {
      const source = '{ path: "a/b" }'
      const result = replaceVariableReferences(source, 'a', 'liba')
      expect(result).toBe('{ path: "a/b" }')
    })

    it('单字符变量名不应改写模板字面量文本', () => {
      const source = '{ path: `a/b` }'
      const result = replaceVariableReferences(source, 'a', 'liba')
      expect(result).toBe('{ path: `a/b` }')
    })
  })

  describe('模板字面量插值表达式', () => {
    it('应该替换插值中的单字符变量', () => {
      const source = '{ path: `${a}/b` }'
      const result = replaceVariableReferences(source, 'a', 'liba')
      expect(result).toBe('{ path: `${liba}/b` }')
    })

    it('应该替换插值中的多字符变量', () => {
      const source = '{ path: `/api/${name}` }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ path: `/api/${libidconfigname}` }')
    })

    it('应该只替换插值部分而不动文本部分', () => {
      const source = '{ path: `name/${name}` }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ path: `name/${libidconfigname}` }')
    })

    it('应该处理插值中的对象简写', () => {
      const source = '{ load: () => `${fn({ name })}` }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ load: () => `${fn({ name: libidconfigname })}` }')
    })

    it('应该跳过转义插值中的变量', () => {
      const source = '{ path: `\\${a}` }'
      const result = replaceVariableReferences(source, 'a', 'liba')
      expect(result).toBe('{ path: `\\${a}` }')
    })
  })

  describe('数组中的变量', () => {
    it('应该替换数组中的变量', () => {
      const source = '[name, value]'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('[libidconfigname, value]')
    })

    it('应该处理数组中的对象', () => {
      const source = '[{ name }, value]'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('[{ name: libidconfigname }, value]')
    })
  })

  describe('函数参数', () => {
    it('应该替换函数调用中的变量', () => {
      const source = 'callback(name)'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('callback(libidconfigname)')
    })

    it('应该处理复杂表达式', () => {
      const source = 'const abc = { id: params.id, name }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe(
        'const abc = { id: params.id, name: libidconfigname }'
      )
    })

    it('应该处理多个变量引用', () => {
      const source = 'name + name + "test"'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('libidconfigname + libidconfigname + "test"')
    })
  })

  describe('边缘情况', () => {
    it('应该正确处理计算属性键', () => {
      const source = '{ [name]: value }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ [libidconfigname]: value }')
    })

    it('应该正确处理方法简写', () => {
      const source = '{ name() { return 1 } }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ name() { return 1 } }')
    })

    it('应该正确处理 getter/setter', () => {
      const source = '{ get name() { return value } }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('{ get name() { return value } }')
    })

    it('应该正确处理析构参数', () => {
      const source = '({ name }) => name'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('({ name }) => libidconfigname')
    })

    it('应该正确处理函数参数中的对象简写', () => {
      const source = 'function test({ name }) { return name }'
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe('function test({ name }) { return libidconfigname }')
    })
  })

  describe('综合场景', () => {
    it('应该处理实际配置文件中的场景', () => {
      const source = `({ params }) => {
        const name = 'lib'
        const abc = { id: params.id, name }
        return abc
      }`
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe(`({ params }) => {
        const libidconfigname = 'lib'
        const abc = { id: params.id, name: libidconfigname }
        return abc
      }`)
    })

    it('应该处理嵌套函数和对象', () => {
      const source = `({ params }) => {
        const ghi = <T,>(callback: () => T) => {
          def(callback)
        }
        ghi(myLoader)
        const abc = { id: params.id, name }
        return abc
      }`
      const result = replaceVariableReferences(
        source,
        'name',
        'libidconfigname'
      )
      expect(result).toBe(`({ params }) => {
        const ghi = <T,>(callback: () => T) => {
          def(callback)
        }
        ghi(myLoader)
        const abc = { id: params.id, name: libidconfigname }
        return abc
      }`)
    })
  })
})
