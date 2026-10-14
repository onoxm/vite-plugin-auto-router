import { describe, expect, it } from 'vitest'
import {
  findMatchingBracket,
  skipRegexLiteral
} from '../../../plugin/src/utils/string-scanner'

/**
 * `skipRegexLiteral`：把 `/` 处的正则字面量整体跳过。
 * 判据是「前一个有效记号」，因此除号 / 注释 / JSX 的 `</div>` 都不能被误判成正则开始，
 * 而正则内部的 `"` `'` 也不能漏出来 —— 后者会让向后的字符串扫描吞掉后续代码。
 */
describe('utils/string-scanner - skipRegexLiteral', () => {
  const skipAtFirstSlash = (src: string): number =>
    skipRegexLiteral(src, src.indexOf('/'))

  it('整体跳过带引号的正则（含 flags）', () => {
    const src = `const RE = /(?:from|import)\\s*"(\\/[^"]+)"/g`
    const end = skipAtFirstSlash(src)
    // 连 `/g` 的 flags 一起跳过：正则里的三个 `"` 都不构成字符串
    expect(src.slice(end)).toBe('')
    expect(src.slice(end - 2)).toBe('/g')
  })

  it('字符组内的 `/` 不闭合正则', () => {
    const src = `/[/]/g rest`
    expect(src.slice(skipAtFirstSlash(src))).toBe(' rest')
  })

  it('转义的 `/` 不闭合正则', () => {
    const src = `/a\\/b/g rest`
    expect(src.slice(skipAtFirstSlash(src))).toBe(' rest')
  })

  it('除号不当作正则开始', () => {
    const src = 'const half = total / 2'
    expect(skipAtFirstSlash(src)).toBe(src.indexOf('/'))
  })

  it('`)` `]` 之后按除号处理', () => {
    expect(skipAtFirstSlash('(a) / 2')).toBe('(a) / 2'.indexOf('/'))
    expect(skipAtFirstSlash('arr[0] / 2')).toBe('arr[0] / 2'.indexOf('/'))
  })

  it('注释（`//` `/*`）不当作正则开始', () => {
    expect(skipAtFirstSlash('// x')).toBe(0)
    expect(skipAtFirstSlash('/* x */')).toBe(0)
  })

  it('JSX 的闭合标签 `</div>` 不当作正则开始', () => {
    const src = '</div> <span>a</span>'
    // 非正则时原样返回传入位置（`/` 的下标），即没有跳过任何字符
    expect(skipAtFirstSlash(src)).toBe(src.indexOf('/'))
  })

  it('关键词之后当作正则开始（`return` / `typeof`）', () => {
    const src = 'return /a/g rest'
    expect(src.slice(skipAtFirstSlash(src))).toBe(' rest')
    const typeofSrc = 'typeof /a/g rest'
    expect(typeofSrc.slice(skipAtFirstSlash(typeofSrc))).toBe(' rest')
  })

  it('箭头 `=>` 之后当作正则开始（表达式体直接是正则）', () => {
    const src = '() => /a"/g rest'
    expect(src.slice(skipAtFirstSlash(src))).toBe(' rest')
  })

  it('JSX 文本里的 `>` 之后按除号处理（不当作正则开始）', () => {
    const src = '<div>a > / b</div>'
    expect(skipAtFirstSlash(src)).toBe(src.indexOf('/'))
  })

  it('未在同一行闭合时按非正则处理（正则不能跨行）', () => {
    const src = '/abc\nexport default {}'
    expect(skipAtFirstSlash(src)).toBe(0)
  })

  it('非 `/` 位置原样返回', () => {
    expect(skipRegexLiteral('abc', 0)).toBe(0)
  })
})

/**
 * `findMatchingBracket`：正则字面量里的配对字符与引号不能参与深度计算。
 * 对象字面量、JSX 的 `{ expr }`、`minifyFunctionSource` 都走这个函数，正则里出现
 * `{}` `()` `[]` 时算错深度，或停在未闭合的引号上，都会让配对失败（返回 -1）。
 */
describe('utils/string-scanner - findMatchingBracket 跳过正则字面量', () => {
  const matchAtOpen = (src: string, open: string, close: string): number =>
    findMatchingBracket(src, src.indexOf(open), open, close)

  it('正则里的花括号与引号不参与配对', () => {
    const src = 'fn({ pattern: /[{}]"/ })'
    expect(matchAtOpen(src, '(', ')')).toBe(src.length - 1)
  })

  it('正则里的引号不被当成字符串定界符', () => {
    const src = '{ a: /"/, b: 1 }'
    expect(matchAtOpen(src, '{', '}')).toBe(src.length - 1)
  })

  it('对照：除号不误判为正则，配对结果不变', () => {
    const src = '{ a: total / 2, b: 1 }'
    expect(matchAtOpen(src, '{', '}')).toBe(src.length - 1)
  })
})
