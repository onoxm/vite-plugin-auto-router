/**
 * 页面内联路由配置（`export const routeConfig = {...}`）的提取器
 * @description 决策与边界见 `docs/roadmap.md`「0.12.x 之后 — 配置内联」：
 *              - 只读页面文件自身，不跟随 re-export / 先 import 再 export
 *              - 形状规则与 `*.config.*` 默认导出完全一致（复用 `parseConfigValueAt`）
 *              - 搬运口径是**最小闭包**：只搬 `routeConfig`（传递）引用到的本文件顶层
 *                定义与 import，组件自身的定义与 import 原样留在原地
 *              - 闭包按「名字是否出现在源码词法文本里」求传递闭包，不做作用域分析
 *                （档 1）；同名的局部变量可能多搬，通常无害
 */
import { readIdentifier } from '../parser/tokenizer'
import type { ImportInfo, TopLevelDef } from '../parser/top-level-scanner'
import { scanTopLevel } from '../parser/top-level-scanner'
import { parseConfigValueAt } from '../parser/config-parser'
import { findVueScriptBlocks } from '../parser/vue-sfc'
import { isValidIdentifier } from '../utils/identifier-char'
import {
  skipBlockComment,
  skipLineComment,
  skipRegexLiteral,
  skipStringLiteral
} from '../utils/string-scanner'

/** 默认导出名：插件选项传 `true` 时使用 */
export const DEFAULT_ROUTE_CONFIG_NAME = 'routeConfig'

/** 形状不符时的统一提示（与 `*.config.*` 的警告保持同一口径） */
export const ROUTE_CONFIG_SHAPE_HINT =
  'Expected an object literal, defineConfig({...}), or an arrow/function returning an object.'

/** JS 关键字 + 严格模式保留字：不能作为导出名 */
const RESERVED_WORDS = new Set([
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'implements',
  'import',
  'in',
  'instanceof',
  'interface',
  'let',
  'new',
  'null',
  'package',
  'private',
  'protected',
  'public',
  'return',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'var',
  'void',
  'while',
  'with',
  'yield',
  'await'
])

/**
 * 解析插件选项 `routeConfig` 为「要查找的导出名」
 * @param option `undefined` / `false` 关闭；`true` 使用默认名；字符串使用该名
 * @returns 关闭时返回 null
 * @throws 自定义名不是合法标识符 / 为 `default` / 为保留字 / 含空白时抛出
 */
export function resolveRouteConfigExportName(
  option: boolean | string | undefined
): string | null {
  if (option === undefined || option === false) return null
  if (option === true) return DEFAULT_ROUTE_CONFIG_NAME

  if (typeof option !== 'string') {
    throw new Error(
      `Invalid "routeConfig" option: expected boolean or string, got ${typeof option}.`
    )
  }

  const name = option
  if (name.length === 0 || name.trim() !== name) {
    throw new Error(
      `Invalid "routeConfig" option: ${JSON.stringify(name)} must be a non-empty name without surrounding whitespace.`
    )
  }

  const valid = isValidIdentifier(name)
  if (!valid || RESERVED_WORDS.has(name)) {
    throw new Error(
      `Invalid "routeConfig" option: ${JSON.stringify(name)} is not a usable JS identifier. ` +
        `Expected an identifier that is not "default" and not a reserved word.`
    )
  }

  return name
}

export interface InlineConfigExtraction {
  value: Record<string, unknown>
  imports: Array<{
    name: string
    source: string
    kind: 'default' | 'named' | 'namespace'
    exported?: string
  }>
  topLevelDefs: TopLevelDef[]
}

export type InlineConfigResult =
  | { status: 'absent' }
  | { status: 'invalid' }
  | ({ status: 'ok' } & InlineConfigExtraction)

/**
 * 收集源码词法文本里出现的标识符（字符串 / 注释 / 正则整体跳过；模板插值按代码处理）
 * @description 不做作用域分析：对象键、参数名也会被收集，这是档 1 的已知多搬来源。
 */
export function collectIdentifierRefs(src: string): Set<string> {
  const refs = new Set<string>()
  // 模式栈：code / template，用于让模板字面量 `${...}` 里的表达式按代码扫描
  const modes: Array<'code' | 'template'> = ['code']
  // 每个 `code` 层的花括号深度（仅插值层需要，0 表示当前 `}` 会结束插值）
  const braceDepths: number[] = []
  let i = 0

  while (i < src.length) {
    const ch = src[i]

    if (modes[modes.length - 1] === 'template') {
      if (ch === '\\') {
        i += 2
        continue
      }
      if (ch === '`') {
        modes.pop()
        i++
        continue
      }
      if (ch === '$' && src[i + 1] === '{') {
        modes.push('code')
        braceDepths.push(0)
        i += 2
        continue
      }
      i++
      continue
    }

    if (ch === '"' || ch === "'") {
      i = skipStringLiteral(src, i)
      continue
    }
    if (ch === '`') {
      modes.push('template')
      i++
      continue
    }
    if (ch === '/' && src[i + 1] === '/') {
      i = skipLineComment(src, i)
      continue
    }
    if (ch === '/' && src[i + 1] === '*') {
      i = skipBlockComment(src, i)
      continue
    }
    if (ch === '/') {
      const afterRegex = skipRegexLiteral(src, i)
      if (afterRegex > i) {
        i = afterRegex
        continue
      }
    }

    if (braceDepths.length > 0) {
      if (ch === '{') {
        braceDepths[braceDepths.length - 1]++
        i++
        continue
      }
      if (ch === '}') {
        const depth = braceDepths[braceDepths.length - 1]
        if (depth === 0) {
          braceDepths.pop()
          modes.pop()
        } else {
          braceDepths[braceDepths.length - 1] = depth - 1
        }
        i++
        continue
      }
    }

    const ident = readIdentifier(src, i)
    if (ident) {
      refs.add(ident.name)
      i = ident.end
      continue
    }

    i++
  }

  return refs
}

interface ClosureResult {
  topLevelDefs: TopLevelDef[]
  imports: Array<{
    name: string
    source: string
    kind: ImportInfo['kind']
    exported?: string
  }>
}

/**
 * 从 `rootName` 的声明出发求最小闭包
 * @description 只搬「本文件顶层定义」与「这些定义引用到的 import」。自由标识符
 *              （对象键、参数名、全局变量）找不到定义时直接忽略 —— 不变式已收窄为
 *              「routeConfig 直接引用的名字必须有定义或 import」，不检查任意自由名。
 */
function computeClosure(
  scan: ReturnType<typeof scanTopLevel>,
  rootName: string
): ClosureResult {
  const defsByName = new Map<string, TopLevelDef>()
  for (const def of scan.topLevelDefs) {
    if (!defsByName.has(def.name)) defsByName.set(def.name, def)
  }

  const rootDef = defsByName.get(rootName)
  const pending: string[] = rootDef
    ? Array.from(collectIdentifierRefs(rootDef.source))
    : []

  const visited = new Set<string>([rootName])
  const needed = new Set<string>()
  const neededImports = new Set<string>()

  while (pending.length > 0) {
    const name = pending.pop()!
    if (visited.has(name)) continue
    visited.add(name)

    if (scan.imports.has(name)) {
      // 类型专用导入在值空间不存在：搬进生成文件既不合法（虚拟模块会被重写成
      // 相对路径），也没有运行时意义
      if (!scan.imports.get(name)!.typeOnly) neededImports.add(name)
      continue
    }

    const def = defsByName.get(name)
    if (!def) continue
    needed.add(name)
    for (const ref of collectIdentifierRefs(def.source)) pending.push(ref)
  }

  return {
    // 按原始声明顺序输出，保证生成结果稳定（不随遍历顺序抖动）
    topLevelDefs: scan.topLevelDefs.filter(def => needed.has(def.name)),
    imports: Array.from(scan.imports.entries())
      .filter(([name, info]) => neededImports.has(name) && !info.typeOnly)
      .map(([name, info]) => ({
        name,
        source: info.source,
        kind: info.kind,
        exported: info.exported
      }))
  }
}

/** 在单段脚本源码里提取；返回 absent 表示本段没有该导出 */
function extractFromScript(
  source: string,
  exportName: string
): InlineConfigResult {
  const scan = scanTopLevel(source)

  const declared =
    scan.topLevelVars.has(exportName) ||
    scan.topLevelDefs.some(def => def.name === exportName)
  // 未导出 → 只是同名局部变量，不算配置；根本没声明 → 本文件没有内联配置
  if (!scan.exportedNames.has(exportName)) {
    return { status: 'absent' }
  }
  // 导出了但不是变量声明（函数 / 类 / re-export）：形状不可能是配置对象
  const initPos = scan.topLevelVars.get(exportName)
  if (initPos === undefined) {
    return declared ? { status: 'invalid' } : { status: 'absent' }
  }

  const value = parseConfigValueAt(source, initPos, scan)
  if (!value) return { status: 'invalid' }

  const closure = computeClosure(scan, exportName)
  return { status: 'ok', value, ...closure }
}

/**
 * 从页面文件源码提取内联配置
 * @param isVue Vue SFC 只在 `<script>` 块内扫描；`<template>` / `<style>` 中的同名文本
 *              不参与词法分析
 * @returns `absent`（没有配置）/ `invalid`（有导出但形状不符）/ `ok`（含最小闭包）
 */
export function extractInlineRouteConfig(
  source: string,
  exportName: string,
  isVue: boolean
): InlineConfigResult {
  if (!source || !source.trim()) return { status: 'absent' }

  if (!isVue) return extractFromScript(source, exportName)

  let sawInvalid = false
  for (const block of findVueScriptBlocks(source)) {
    const result = extractFromScript(block.content, exportName)
    if (result.status === 'ok') return result
    if (result.status === 'invalid') sawInvalid = true
  }

  return sawInvalid ? { status: 'invalid' } : { status: 'absent' }
}
