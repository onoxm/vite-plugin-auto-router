/**
 * 构建产物（.d.ts）后处理
 * @description 从 vite.config.ts 抽出的独立模块：虚拟模块声明拷贝、注释剥离、空行归一。
 *              抽出的理由有二：构建配置只保留「何时调用」，
 *              以及这几个纯字符串函数可以在单测里直接 import 验证边界（如正则字面量）。
 */
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST_DIR = fileURLToPath(new URL('../dist', import.meta.url))
const SRC_VIRTUAL_DTS = fileURLToPath(
  new URL('../src/virtual.d.ts', import.meta.url)
)

/**
 * 递归收集目录下所有 .d.ts 文件
 */
export function collectDtsFiles(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) collectDtsFiles(full, files)
    else if (entry.endsWith('.d.ts')) files.push(full)
  }
  return files
}

/**
 * 判断 pos 处的 `/` 是否可能开启正则字面量。
 * 依据是「前一个有效字符」：处在表达式位置（行首、`(`、`,`、`=`、`:`、`|`、`&`、
 * `[`、`{`、`;` 等）才可能是正则；标识符 / 数字 / `)` / `]` 之后必定是除法。
 * 不区分这两种情况，正则内部的引号会被当成字符串起始，后续注释剥离就会错位。
 */
function canStartRegex(code: string, pos: number): boolean {
  let i = pos - 1
  while (i >= 0 && /\s/.test(code[i])) i--
  if (i < 0) return true
  return !/[\w$)\]]/.test(code[i])
}

/**
 * 跳过 pos 处的正则字面量（处理字符类 `[...]` 与转义），返回结束位置。
 * 未闭合（提前遇到换行）时按普通字符处理，返回 pos + 1，避免吞掉后续内容。
 */
function skipRegexLiteral(code: string, pos: number): number {
  let i = pos + 1
  let inClass = false
  while (i < code.length) {
    const ch = code[i]
    if (ch === '\\') {
      i += 2
      continue
    }
    if (ch === '\n') return pos + 1
    if (ch === '[') inClass = true
    else if (ch === ']') inClass = false
    else if (ch === '/' && !inClass) return i + 1
    i++
  }
  return pos + 1
}

/**
 * 移除代码中的注释：跳过字符串字面量与正则字面量，保留三斜线指令（///）
 */
export function stripComments(code: string): string {
  let out = ''
  let i = 0
  const n = code.length
  while (i < n) {
    const ch = code[i]
    if (ch === '"' || ch === "'" || ch === '`') {
      out += ch
      i++
      while (i < n) {
        if (code[i] === '\\' && i + 1 < n) {
          out += code[i] + code[i + 1]
          i += 2
          continue
        }
        out += code[i]
        i++
        if (code[i - 1] === ch) break
      }
      continue
    }
    if (ch === '/' && code[i + 1] === '/') {
      const lineStart = code.lastIndexOf('\n', i - 1) + 1
      const isDirective =
        code.startsWith('///', i) && code.slice(lineStart, i).trim() === ''
      const nl = code.indexOf('\n', i)
      const end = nl === -1 ? n : nl
      if (isDirective) out += code.slice(i, end)
      i = end
      continue
    }
    if (ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2)
      i = end === -1 ? n : end + 2
      continue
    }
    if (ch === '/' && canStartRegex(code, i)) {
      const end = skipRegexLiteral(code, i)
      out += code.slice(i, end)
      i = end
      continue
    }
    out += ch
    i++
  }
  return out
}

/**
 * 折叠连续空行、去除行尾空白
 */
export function normalizeDts(text: string): string {
  const lines = text.split('\n').map(line => line.replace(/[ \t]+$/g, ''))
  const out: string[] = []
  for (const line of lines) {
    if (
      line.trim() === '' &&
      (out.length === 0 || out[out.length - 1].trim() === '')
    )
      continue
    out.push(line)
  }
  while (out.length > 0 && out[out.length - 1].trim() === '') out.pop()
  return out.length > 0 ? out.join('\n') + '\n' : ''
}

/**
 * 产物后处理：
 * 1. 拷贝 `src/virtual.d.ts`（vite-plugin-dts 只从 .ts 生成 .d.ts，不拷贝已有声明文件）
 * 2. 仅保留插件选项类型（OnoVitePluginOptionsBase 声明处）的 JSDoc，其余注释全部移除
 */
export function postProcessDts(distDir: string = DIST_DIR): void {
  const distSrcDir = join(distDir, 'src')
  mkdirSync(distSrcDir, { recursive: true })
  copyFileSync(SRC_VIRTUAL_DTS, join(distSrcDir, 'virtual.d.ts'))

  for (const file of collectDtsFiles(distDir)) {
    const content = readFileSync(file, 'utf-8')
    if (/interface\s+OnoVitePluginOptionsBase/.test(content)) continue
    const stripped = normalizeDts(stripComments(content))
    if (stripped !== content) writeFileSync(file, stripped)
  }
}
