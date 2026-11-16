import { describe, expect, it } from 'vitest'
import { scanTopLevel } from '../../../plugin/src/parser/top-level-scanner'

/**
 * `scanTopLevel` 在识别 const / let / var / function / class 时用
 * `src.startsWith(keyword, pos)` 计算关键字长度（零拷贝，不再 slice 剩余整串）。
 * 这里断言各类声明的名字与源码被正确切出，防止关键字长度写错导致名字串位。
 */
describe('parser/top-level-scanner - 顶层声明关键字识别', () => {
  describe('变量声明', () => {
    it('const（5 个字符）', () => {
      const result = scanTopLevel('const alpha = 1')
      expect(result.topLevelVars.has('alpha')).toBe(true)
      expect(result.topLevelDefs.map(d => d.name)).toEqual(['alpha'])
      expect(result.topLevelDefs[0].source).toBe('const alpha = 1')
    })

    it('let（3 个字符）', () => {
      const result = scanTopLevel('let beta = 2')
      expect(result.topLevelVars.has('beta')).toBe(true)
      expect(result.topLevelDefs.map(d => d.name)).toEqual(['beta'])
      expect(result.topLevelDefs[0].source).toBe('let beta = 2')
    })

    it('var（3 个字符）', () => {
      const result = scanTopLevel('var gamma = 3')
      expect(result.topLevelVars.has('gamma')).toBe(true)
      expect(result.topLevelDefs.map(d => d.name)).toEqual(['gamma'])
    })

    it('const 的多字符名字不会被截断为剩余关键字片段', () => {
      // 若关键字长度误用 3，readIdentifier 会从 'st' 起读 → 名字变成 'st'
      const result = scanTopLevel('const delta = 4')
      expect(result.topLevelVars.has('delta')).toBe(true)
      expect(result.topLevelVars.has('st')).toBe(false)
    })

    it('一行内多个声明按出现顺序记录', () => {
      const result = scanTopLevel('const one = 1; const two = 2')
      expect(result.topLevelVars.has('one')).toBe(true)
      expect(result.topLevelVars.has('two')).toBe(true)
    })

    it('箭头函数声明被完整吞掉（不越界到下一行）', () => {
      const result = scanTopLevel('const fn = () => 1\nconst other = 2')
      expect(result.topLevelVars.has('fn')).toBe(true)
      expect(result.topLevelVars.has('other')).toBe(true)
      expect(result.topLevelDefs[0].source).toBe('const fn = () => 1')
    })
  })

  describe('函数与类声明', () => {
    it('function（8 个字符）', () => {
      const result = scanTopLevel('function foo() { return 1 }')
      expect(result.topLevelDefs.map(d => d.name)).toEqual(['foo'])
      expect(result.topLevelDefs[0].source).toBe('function foo() { return 1 }')
    })

    it('class（5 个字符）', () => {
      const result = scanTopLevel('class Bar { run() {} }')
      expect(result.topLevelDefs.map(d => d.name)).toEqual(['Bar'])
      expect(result.topLevelDefs[0].source).toBe('class Bar { run() {} }')
    })

    it('function 的多字符名字不会被截断为关键字片段', () => {
      // 若关键字长度误用 5，readIdentifier 会从 'tion' 起读 → 名字变成 'tion'
      const result = scanTopLevel('function baz() {}')
      expect(result.topLevelDefs.map(d => d.name)).toEqual(['baz'])
      expect(result.topLevelDefs.map(d => d.name)).not.toContain('tion')
    })
  })

  describe('兜底：非声明语句不产生定义', () => {
    it('表达式语句被跳过', () => {
      const result = scanTopLevel('foo(1)\nbar(2)')
      expect(result.topLevelDefs).toHaveLength(0)
    })
  })

  /**
   * 页面文件（不再只是配置文件）会带类型标注、多行初始化器与 `satisfies`。
   * 这些形态原先一律在 `:` 处早退，并把残片并进下一条声明。
   */
  describe('变量声明：类型标注与多行初始化器', () => {
    it('带类型标注的 const 仍记录变量与完整源码', () => {
      const result = scanTopLevel(
        "const pageMeta: PageMeta = { title: '关于' }"
      )
      expect(result.topLevelVars.has('pageMeta')).toBe(true)
      expect(result.topLevelDefs[0].source).toBe(
        "const pageMeta: PageMeta = { title: '关于' }"
      )
    })

    it('泛型类型标注里的 = 不会被当成初始化器', () => {
      const result = scanTopLevel(
        'const factory: Handler<T = string> = () => 1'
      )
      expect(result.topLevelVars.has('factory')).toBe(true)
      expect(result.topLevelDefs[0].source).toBe(
        'const factory: Handler<T = string> = () => 1'
      )
    })

    it('函数类型标注里的 => 不会被当成赋值', () => {
      const result = scanTopLevel('const cb: (a: string) => void = (a) => a')
      expect(result.topLevelVars.has('cb')).toBe(true)
      expect(result.topLevelDefs[0].source).toBe(
        'const cb: (a: string) => void = (a) => a'
      )
    })

    it('带类型标注的箭头函数（参数解构 + 函数体）完整保留', () => {
      const src = [
        'const loader: Loader = async ({ params }: Args) => {',
        '  return params',
        '}',
        'const after = 1'
      ].join('\n')
      const result = scanTopLevel(src)
      expect(result.topLevelDefs[0].source).toBe(
        [
          'const loader: Loader = async ({ params }: Args) => {',
          '  return params',
          '}'
        ].join('\n')
      )
      expect(result.topLevelVars.has('after')).toBe(true)
    })

    it('多行对象初始化器不会被第一个换行截断', () => {
      const src = [
        'const cfg = {',
        "  title: 'x'",
        '}',
        'const after = 1'
      ].join('\n')
      const result = scanTopLevel(src)
      expect(result.topLevelDefs[0].source).toBe(
        ['const cfg = {', "  title: 'x'", '}'].join('\n')
      )
      expect(result.topLevelDefs[1].source).toBe('const after = 1')
    })

    it('satisfies 后缀属于同一条声明', () => {
      const result = scanTopLevel(
        "const cfg = { title: 'x' } satisfies PageConfig\nconst after = 1"
      )
      expect(result.topLevelDefs[0].source).toBe(
        "const cfg = { title: 'x' } satisfies PageConfig"
      )
    })

    it('不支持的形态（解构）整条跳过，残片不并进下一条声明', () => {
      const src = ['const { a } = obj', 'const after = 1'].join('\n')
      const result = scanTopLevel(src)
      expect(result.topLevelDefs.map(d => d.name)).toEqual(['after'])
      expect(result.topLevelDefs[0].source).toBe('const after = 1')
    })
  })

  describe('顶层 type / interface', () => {
    it('interface 进入 topLevelDefs，且不并进下一条 const', () => {
      const src = [
        'interface PageMeta {',
        '  a: string',
        '}',
        'const b = 2'
      ].join('\n')
      const result = scanTopLevel(src)
      expect(result.topLevelDefs.map(d => d.name)).toEqual(['PageMeta', 'b'])
      expect(result.topLevelDefs[1].source).toBe('const b = 2')
    })

    it('多行 type 别名完整保留', () => {
      const src = ['type Kind =', "  | 'a'", "  | 'b'", 'const b = 1'].join(
        '\n'
      )
      const result = scanTopLevel(src)
      expect(result.topLevelDefs.map(d => d.name)).toEqual(['Kind', 'b'])
      expect(result.topLevelDefs[0].source).toBe(
        ['type Kind =', "  | 'a'", "  | 'b'"].join('\n')
      )
    })

    it('export type / export interface 也进入 topLevelDefs（含 export 前缀）', () => {
      const src = [
        'export type Id = string',
        'export interface Props {',
        '  id: Id',
        '}',
        'const b = 1'
      ].join('\n')
      const result = scanTopLevel(src)
      expect(result.topLevelDefs.map(d => d.name)).toEqual(['Id', 'Props', 'b'])
      expect(result.topLevelDefs[0].source).toBe('export type Id = string')
      expect(result.topLevelDefs[1].source).toBe(
        ['export interface Props {', '  id: Id', '}'].join('\n')
      )
    })
  })

  describe('函数声明边界', () => {
    it('返回类型是对象字面量类型时，源码止于函数体而非返回类型', () => {
      const src = [
        'function make(): { a: string } {',
        "  return { a: '' }",
        '}',
        'const after = 1'
      ].join('\n')
      const result = scanTopLevel(src)
      expect(result.topLevelDefs[0].source).toBe(
        ['function make(): { a: string } {', "  return { a: '' }", '}'].join(
          '\n'
        )
      )
      expect(result.topLevelDefs[1].name).toBe('after')
    })

    it('函数体花括号不配对时该定义无效（不截断搬走）', () => {
      const result = scanTopLevel('function broken() {\n  const a = 1')
      expect(result.topLevelDefs).toHaveLength(0)
    })
  })

  /**
   * `import Default, { named } from 'x'` 里 `{` 早于 `from`，命名分支会接管整条
   * 语句且只解析花括号内部 —— default 名必须在分支判断前单独取出，否则整段丢失。
   */
  describe('Import 解析', () => {
    it('default + 命名混合导入：两个名字都记录', () => {
      const result = scanTopLevel("import React, { lazy } from 'react'")

      expect(result.imports.get('React')).toEqual({
        source: 'react',
        kind: 'default'
      })
      expect(result.imports.get('lazy')).toEqual({
        source: 'react',
        kind: 'named',
        exported: 'lazy'
      })
    })

    it('default + 命名空间混合导入：两个名字都记录', () => {
      const result = scanTopLevel("import React, * as R from 'react'")

      expect(result.imports.get('React')).toEqual({
        source: 'react',
        kind: 'default'
      })
      expect(result.imports.get('R')).toEqual({
        source: 'react',
        kind: 'namespace'
      })
    })

    it('default + 命名混合导入（换行分隔）同样被识别', () => {
      const result = scanTopLevel("import React\n  , { lazy } from 'react'")
      expect(result.imports.get('React')?.kind).toBe('default')
      expect(result.imports.get('lazy')?.kind).toBe('named')
    })

    it('纯 default 导入仍是 default（不因新增前置逻辑重复/漏记）', () => {
      const result = scanTopLevel("import React from 'react'")
      expect(result.imports.get('React')).toEqual({
        source: 'react',
        kind: 'default'
      })
    })

    it('含 { 的后续语句不会把纯 default 导入误判为命名导入', () => {
      const result = scanTopLevel(
        "import React from 'react'\nconst o = { a: 1 }"
      )
      expect(result.imports.get('React')).toEqual({
        source: 'react',
        kind: 'default'
      })
    })

    it('type-only 导入不产生名为 type 的 default 条目', () => {
      const result = scanTopLevel("import type { ReactNode } from 'react'")
      expect(result.imports.has('type')).toBe(false)
      expect(result.imports.get('ReactNode')).toEqual({
        source: 'react',
        kind: 'named',
        exported: 'ReactNode',
        typeOnly: true
      })
    })

    it('行内 `type` 修饰符标记为 type-only（同一条语句里的值导入不受影响）', () => {
      const result = scanTopLevel(
        "import { type ReactNode, useState } from 'react'"
      )
      expect(result.imports.get('ReactNode')?.typeOnly).toBe(true)
      expect(result.imports.get('useState')?.typeOnly).toBeUndefined()
    })

    it('纯命名导入不产生多余条目', () => {
      const result = scanTopLevel("import { ref, computed } from 'vue'")
      expect(Array.from(result.imports.keys()).sort()).toEqual([
        'computed',
        'ref'
      ])
    })
  })

  /**
   * 回归：主循环遇到未闭合的字符串定界符会 `break`，而正则字面量里的 `"` 正是
   * 这种「看起来像定界符」的字符 —— 不把正则整体跳过，后面的语句就再也扫不到。
   */
  describe('正则字面量', () => {
    it('顶层正则里的引号不吞掉后续声明', () => {
      const result = scanTopLevel('/"/.test(name)\nconst after = 1')
      expect(result.topLevelVars.has('after')).toBe(true)
    })

    it('顶层正则里的引号不吞掉 export default 的位置', () => {
      const result = scanTopLevel('/"/.test(name)\nexport default {}')
      expect(result.exportDefaultPos).toBeGreaterThan(0)
    })
  })
})
