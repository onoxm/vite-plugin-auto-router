/**
 * 构建产物（.d.ts）后处理
 * @description 从 vite.config.ts 抽出的独立模块：虚拟模块声明的**渲染**、注释剥离、空行归一。
 *              抽出的理由有三：构建配置只保留「何时调用」；这几个纯字符串函数可以在单测里
 *              直接 import 验证边界（如正则字面量）；`renderVirtualDts` 让随包发布的
 *              `dist/src/virtual.d.ts` 由 `src/core/page-config-type.ts` 的常量渲染出来，
 *              而不是拷贝一份手写文本 —— 生成文件里嵌的 PageConfig 与 TS 看到的 PageConfig
 *              从此同源（仓库内的 `src/virtual.d.ts` 只是镜像，由用例断言两者一致）。
 */
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  REACT_PAGE_CONFIG_TYPE,
  ROUTE_CONFIG_ALIAS,
  VUE_PAGE_CONFIG_TYPE
} from '../src/core/page-config-type'
// 空白判定与源码侧共用同一实现（此前这里内联了一份 `/\s/`）
import { isWhitespaceChar } from '../src/utils/string-scanner'

const DIST_DIR = fileURLToPath(new URL('../dist', import.meta.url))

/** 把多行类型文本整体缩进 `pad`，使其嵌入 declare module 时排版与镜像一致 */
const indentBlock = (text: string, pad: string): string =>
  text.replace(/\n/g, `\n${pad}`)

/**
 * 渲染随包发布的虚拟模块声明
 * @description 类型文本取自 `src/core/page-config-type.ts`（生成文件用的同一份常量），
 *              因此「生成路由文件里的 PageConfig」与「TS 解析 virtual: 模块看到的 PageConfig」
 *              不可能漂移。仓库内的 `src/virtual.d.ts` 是它的镜像，供未构建时 tsc / IDE 使用。
 */
export function renderVirtualDts(): string {
  return `declare module 'virtual:onoxm-auto-router/react' {
  import type { RouteObject } from 'react-router'

  export ${indentBlock(REACT_PAGE_CONFIG_TYPE, '  ')}

  export ${indentBlock(ROUTE_CONFIG_ALIAS, '  ')}

  export const defineConfig: (config: PageConfig) => PageConfig
  export const routes: RouteObject[]
}

declare module 'virtual:onoxm-auto-router/vue' {
  import type { RouteRecordRaw } from 'vue-router'

  export ${indentBlock(VUE_PAGE_CONFIG_TYPE, '  ')}

  export ${indentBlock(ROUTE_CONFIG_ALIAS, '  ')}

  export const defineConfig: (config: PageConfig) => PageConfig
  export const routes: RouteRecordRaw[]
}
`
}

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
  while (i >= 0 && isWhitespaceChar(code[i])) i--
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
 * 1. 渲染 `dist/src/virtual.d.ts`（vite-plugin-dts 只从 .ts 生成 .d.ts，不产出已有声明文件），
 *    类型文本来自唯一常量，见 `renderVirtualDts`
 * 2. 仅保留插件选项类型（OnoVitePluginOptionsBase 声明处）与上面渲染出的 `virtual.d.ts`
 *    的 JSDoc，其余注释全部移除
 * @description `virtual.d.ts` 必须豁免剥注释：它的 JSDoc 是**用户可见的类型提示**
 *              （如 PageConfig 的 `type` 字段上的 `@deprecated`）。用户项目里
 *              `/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />` 指向的
 *              正是这份产物，剥掉就等于没写。
 */
export function postProcessDts(distDir: string = DIST_DIR): void {
  const distSrcDir = join(distDir, 'src')
  mkdirSync(distSrcDir, { recursive: true })
  const virtualDtsPath = join(distSrcDir, 'virtual.d.ts')
  writeFileSync(virtualDtsPath, renderVirtualDts(), 'utf-8')

  for (const file of collectDtsFiles(distDir)) {
    if (file === virtualDtsPath) continue
    const content = readFileSync(file, 'utf-8')
    if (/interface\s+OnoVitePluginOptionsBase/.test(content)) continue
    const stripped = normalizeDts(stripComments(content))
    if (stripped !== content) writeFileSync(file, stripped)
  }
}
