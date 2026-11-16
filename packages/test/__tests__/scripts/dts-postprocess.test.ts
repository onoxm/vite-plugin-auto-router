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
  renderVirtualDts,
  stripComments
} from '../../../plugin/scripts/dts-postprocess'

/**
 * 单一来源契约：随包发布的 virtual.d.ts 由 `src/core/page-config-type.ts` 的常量渲染，
 * 仓库内的 `src/virtual.d.ts` 只是镜像 —— 两者经同一道后处理（剥注释 + 空行归一）后必须逐字相同，
 * 否则「生成路由文件里嵌的 PageConfig」与「TS 看到的 PageConfig」就会漂移（P3-9 已核过一次同类漂移）。
 */
describe('renderVirtualDts', () => {
  const shipped = (text: string) => normalizeDts(stripComments(text))

  it('渲染产物与仓库内镜像一致（同一道后处理后逐字相同）', () => {
    const mirror = readFileSync(
      new URL('../../../plugin/src/virtual.d.ts', import.meta.url),
      'utf-8'
    )

    const rendered = shipped(renderVirtualDts())

    // 防空集断言：先证明渲染确实产出了两个模块声明，再比对内容
    expect(rendered).toContain(
      "declare module 'virtual:onoxm-auto-router/react'"
    )
    expect(rendered).toContain("declare module 'virtual:onoxm-auto-router/vue'")
    expect(rendered).toContain('export type PageConfig')
    // 面向用户的公开别名：页面里写 `: RouteConfig` 时不引入运行时 import
    expect(rendered).toContain('export type RouteConfig')
    expect(rendered).toBe(shipped(mirror))
  })
})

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

  it('渲染 virtual.d.ts，并只保留选项类型与 virtual.d.ts 自身的 JSDoc', () => {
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

    // vite-plugin-dts 只从 .ts 生成 .d.ts，virtual.d.ts 必须由后处理渲染补上
    expect(existsSync(join(distDir, 'src', 'virtual.d.ts'))).toBe(true)
    const virtualDts = readFileSync(
      join(distDir, 'src', 'virtual.d.ts'),
      'utf-8'
    )
    expect(virtualDts).toContain('virtual:onoxm-auto-router/react')
    // 豁免剥注释：用户项目正是引用这份产物，@deprecated 被剥掉就等于没写
    expect(virtualDts).toContain('@deprecated')
  })
})
