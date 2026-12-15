import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  endsWithIdentifierChar,
  isIdentifierChar,
  isIdentifierCharCode,
  isIdentifierStartCharCode,
  isJsxAttrNameCharCode,
  isValidIdentifier
} from '../../../plugin/src/utils/identifier-char'

const code = (ch: string) => ch.charCodeAt(0)

describe('utils/identifier-char - 标识符字符集', () => {
  it('起始字符：字母 / _ / $ 合法，数字与其他符号非法', () => {
    for (const ch of ['a', 'z', 'A', 'Z', '_', '$']) {
      expect(isIdentifierStartCharCode(code(ch))).toBe(true)
    }
    for (const ch of ['0', '9', '-', ':', '.', '中', ' ']) {
      expect(isIdentifierStartCharCode(code(ch))).toBe(false)
    }
  })

  it('后续字符 = 起始字符 + 数字', () => {
    expect(isIdentifierCharCode(code('9'))).toBe(true)
    expect(isIdentifierCharCode(code('_'))).toBe(true)
    expect(isIdentifierCharCode(code('-'))).toBe(false)
    expect(isIdentifierCharCode(code('中'))).toBe(false)
  })

  it('空串 / 越界索引一律 false（不会退化成匹配字符串 "undefined"）', () => {
    expect(isIdentifierCharCode(''.charCodeAt(0))).toBe(false)
    expect(isIdentifierChar('')).toBe(false)
    expect(isIdentifierChar(undefined as unknown as string)).toBe(false)
    expect(endsWithIdentifierChar('')).toBe(false)
  })

  it('isIdentifierChar 看首字符（用的是「后续字符」集，含数字）', () => {
    expect(isIdentifierChar('abc')).toBe(true)
    expect(isIdentifierChar('$el')).toBe(true)
    expect(isIdentifierChar('_a1')).toBe(true)
    // 仅「首字符是否为标识符字符」，不要求能作标识符起始 —— `1a` 也返回 true
    expect(isIdentifierChar('1a')).toBe(true)
    expect(isIdentifierChar('+x')).toBe(false)
    expect(isIdentifierChar(' ')).toBe(false)
  })

  it('endsWithIdentifierChar 看末字符（用于正则 \\b 边界判定）', () => {
    expect(endsWithIdentifierChar('abc')).toBe(true)
    expect(endsWithIdentifierChar('__ONO_PLACEHOLDER_1__')).toBe(true)
    // 组件 key 末尾是 `)` 时不能加 \b，否则匹配不到
    expect(endsWithIdentifierChar('element)')).toBe(false)
    expect(endsWithIdentifierChar('a-')).toBe(false)
    expect(endsWithIdentifierChar('a.')).toBe(false)
  })

  it('JSX 属性名额外允许 - 与 :', () => {
    expect(isJsxAttrNameCharCode(code('-'))).toBe(true)
    expect(isJsxAttrNameCharCode(code(':'))).toBe(true)
    expect(isJsxAttrNameCharCode(code('_'))).toBe(true)
    expect(isJsxAttrNameCharCode(code(' '))).toBe(false)
    expect(isJsxAttrNameCharCode(code('='))).toBe(false)
    expect(isJsxAttrNameCharCode(code('<'))).toBe(false)
  })

  it('isValidIdentifier 做整串校验', () => {
    for (const name of ['foo', '$el', '_a1', 'A', 'a1B2']) {
      expect(isValidIdentifier(name)).toBe(true)
    }
    for (const name of ['', '1a', 'a-b', 'a b', 'a.b', 'a$b-c']) {
      expect(isValidIdentifier(name)).toBe(false)
    }
  })
})

/**
 * 契约测试：标识符字符集只允许有一处实现。
 * 收敛之前这套字符集散在 5 个文件、7 处、3 种写法里，靠人记住「改一处要改七处」
 * 是记不住的 —— 这里把旧的几种写法直接钉成禁止项。
 */
describe('契约：标识符字符集只有一处实现', () => {
  const srcDir = fileURLToPath(new URL('../../../plugin/src', import.meta.url))
  const ownerFile = path.join(srcDir, 'utils', 'identifier-char.ts')
  const forbiddenSnippets = [
    'A-Za-z0-9_$',
    'a-zA-Z0-9_$',
    'A-Za-z_$',
    'a-zA-Z_$'
  ]

  const collectTsFiles = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return collectTsFiles(full)
      return entry.name.endsWith('.ts') ? [full] : []
    })

  it('扫描确实读到了源码（防止路径写错导致空集永远通过）', () => {
    const files = collectTsFiles(srcDir)
    expect(files.length).toBeGreaterThan(20)
    expect(files).toContain(ownerFile)
  })

  it('owner 之外没有任何文件重复声明这套字符集', () => {
    const offenders: string[] = []

    for (const file of collectTsFiles(srcDir)) {
      if (file === ownerFile) continue
      const content = fs.readFileSync(file, 'utf8')
      for (const snippet of forbiddenSnippets) {
        if (content.includes(snippet)) {
          offenders.push(`${path.relative(srcDir, file)} → ${snippet}`)
        }
      }
    }

    expect(offenders).toEqual([])
  })
})

/**
 * 契约：**单字符空白判定**只有一处实现（`utils/string-scanner.ts` 的 `isWhitespaceChar`）。
 * 收敛前这套判定散在 4 个文件、5 处内联正则里（`core/scanner.ts`、`parser/tokenizer.ts`
 * 的 `WHITESPACE` 常量、`parser/minify-function.ts` 两处、`scripts/dts-postprocess.ts`）。
 *
 * 范围只限**单字符**判定：`\s+` 这类多字符模式（`top-level-scanner.ts` 的
 * `/(\w+)\s+as\s+default/`、`dts-postprocess.ts` 的 `/interface\s+OnoVitePluginOptionsBase/`）
 * 表达的是「连续空白」，不是同一件事，**不在收敛范围内**；因此这里只钉死内联单字符写法。
 */
describe('契约：单字符空白判定只有一处实现', () => {
  const srcDir = fileURLToPath(new URL('../../../plugin/src', import.meta.url))
  const scriptsDir = fileURLToPath(
    new URL('../../../plugin/scripts', import.meta.url)
  )
  const ownerFile = path.join(srcDir, 'utils', 'string-scanner.ts')
  /** 旧写法的两种形态：内联单字符判定，以及局部常量再 `.test()` */
  const forbiddenSnippets = ['/\\s/.test(', '= /\\s/']

  const collectTsFiles = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return collectTsFiles(full)
      return entry.name.endsWith('.ts') ? [full] : []
    })

  it('扫描确实读到了源码（防空集断言）', () => {
    const files = [...collectTsFiles(srcDir), ...collectTsFiles(scriptsDir)]
    expect(files.length).toBeGreaterThan(20)
    expect(files).toContain(ownerFile)
  })

  it('owner 之外没有任何文件内联单字符空白判定', () => {
    const offenders: string[] = []
    const targets = [...collectTsFiles(srcDir), ...collectTsFiles(scriptsDir)]

    for (const file of targets) {
      if (file === ownerFile) continue
      const content = fs.readFileSync(file, 'utf8')
      for (const snippet of forbiddenSnippets) {
        if (content.includes(snippet)) {
          offenders.push(`${path.relative(srcDir, file)} → ${snippet}`)
        }
      }
    }

    expect(offenders).toEqual([])
  })
})
