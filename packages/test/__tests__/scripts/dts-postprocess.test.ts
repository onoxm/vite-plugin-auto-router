import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  normalizeDts,
  postProcessDts,
  stripComments
} from '../../../plugin/scripts/dts-postprocess'

describe('stripComments', () => {
  it('移除行注释与块注释，保留三斜线指令', () => {
    const input = [
      '/// <reference types="vite/client" />',
      'declare const a: number // trailing',
      '/* block */',
      'declare const b: string'
    ].join('\n')

    const out = stripComments(input)

    expect(out).toContain('/// <reference types="vite/client" />')
    expect(out).not.toContain('trailing')
    expect(out).not.toContain('block')
    expect(out).toContain('declare const b: string')
  })

  it('字符串字面量内的注释符原样保留', () => {
    const input = 'type A = "// not a comment" | "/* neither */"'
    expect(stripComments(input)).toBe(input)
  })

  it('正则字面量内的引号不会吞掉后续内容', () => {
    // 旧实现的 bug：正则里的 ' 被当成字符串起始，一路吞到结尾，
    // 结果是后面的块注释没被剥离（正则原文本应原样保留）
    const input = [
      "export const re = /a'b/g",
      '/* comment */',
      'export const n = 1'
    ].join('\n')

    const out = stripComments(input)

    expect(out).toContain("/a'b/g")
    expect(out).not.toContain('comment')
    expect(out).toContain('export const n = 1')
  })

  it('正则字符类里的斜杠不会提前结束正则', () => {
    const input = ['export const re = /[/]/g', '/* c */'].join('\n')

    const out = stripComments(input)

    expect(out).toContain('/[/]/g')
    expect(out).not.toContain('/* c */')
  })

  it('非正则位置的斜杠按普通字符处理', () => {
    const input = ['export const a = b / c', 'export const d = 1'].join('\n')
    expect(stripComments(input)).toBe(input)
  })
})

describe('normalizeDts', () => {
  it('折叠连续空行、去除行尾空白并统一收尾换行', () => {
    const out = normalizeDts('a   \n\n\n\nb\n\n\n')

    expect(out).toBe('a\n\nb\n')
  })

  it('全空白输入返回空串', () => {
    expect(normalizeDts('\n\n   \n')).toBe('')
  })
})

describe('postProcessDts', () => {
  let distDir: string | null = null

  afterEach(() => {
    if (distDir) rmSync(distDir, { recursive: true, force: true })
    distDir = null
  })

  it('拷贝 virtual.d.ts，且只保留选项类型的 JSDoc', () => {
    distDir = mkdtempSync(join(tmpdir(), 'dts-post-'))
    mkdirSync(join(distDir, 'src', 'core'), { recursive: true })

    writeFileSync(
      join(distDir, 'src', 'core', 'options.d.ts'),
      '/** 选项说明 */\nexport interface OnoVitePluginOptionsBase {\n  log?: boolean\n}\n'
    )
    writeFileSync(
      join(distDir, 'src', 'core', 'other.d.ts'),
      '/** 无关注释 */\nexport declare const b: number\n'
    )

    postProcessDts(distDir)

    const optionsDts = readFileSync(
      join(distDir, 'src', 'core', 'options.d.ts'),
      'utf-8'
    )
    const otherDts = readFileSync(
      join(distDir, 'src', 'core', 'other.d.ts'),
      'utf-8'
    )

    expect(optionsDts).toContain('/** 选项说明 */')
    expect(otherDts).not.toContain('无关注释')

    // vite-plugin-dts 不拷贝已有声明文件，virtual.d.ts 必须由后处理补上
    expect(existsSync(join(distDir, 'src', 'virtual.d.ts'))).toBe(true)
  })
})
