/**
 * 配置字段与独立配置模块校验
 * @description 只做校验与告警，不读写缓存、不改写配置内容。
 */

import { warn } from '../utils'
import { isCodeFragment } from '../utils/code-fragment'
import { readIdentifier, skipSpaces } from '../parser/tokenizer'
import { scanTopLevel } from '../parser/top-level-scanner'
import type { SharedScanContext } from './scanner-context'

const CONFIG_FIELD_RULES: ReadonlyArray<{
  field: string
  expected: string
  isValid: (value: unknown) => boolean
}> = [
  {
    field: 'path',
    expected: 'a string',
    isValid: value => typeof value === 'string'
  },
  {
    field: 'name',
    expected: 'a string',
    isValid: value => typeof value === 'string'
  },
  {
    field: 'replacePath',
    expected: 'a string',
    isValid: value => typeof value === 'string'
  },
  {
    field: 'type',
    expected: `'single' or 'wrap'`,
    isValid: value => value === 'single' || value === 'wrap'
  },
  {
    field: 'asIndex',
    expected: 'a boolean',
    isValid: value => typeof value === 'boolean'
  }
]

function describeFieldValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (Array.isArray(value)) return 'an array'
  return 'an object'
}

/**
 * 校验插件消费字段的取值
 * @description 只校验**构建期可静态确定**的值：import 常量 / 函数等以 CodeFragment
 *              形式保存，跳过不报，避免误伤。
 * @returns 每条都是完整错误信息（含文件路径、字段名、实际值与期望值）
 */
export function validateConfigFields(
  config: Record<string, unknown>,
  filePath: string
): string[] {
  const problems: string[] = []
  for (const rule of CONFIG_FIELD_RULES) {
    if (!Object.prototype.hasOwnProperty.call(config, rule.field)) continue
    const value = config[rule.field]
    if (isCodeFragment(value)) continue
    if (rule.isValid(value)) continue
    problems.push(
      `"${rule.field}" must be ${rule.expected}: "${filePath}" sets ${rule.field}: ${describeFieldValue(value)}.`
    )
  }
  return problems
}

/** 同一文件只告警一次（watch / HMR 反复扫描时不刷屏） */
export function warnOnce(
  ctx: SharedScanContext,
  filePath: string,
  message: string
): void {
  if (!ctx.warnedRouteConfigFiles) ctx.warnedRouteConfigFiles = new Set()
  if (ctx.warnedRouteConfigFiles.has(filePath)) return
  ctx.warnedRouteConfigFiles.add(filePath)
  warn(message)
}

export function assertConfigModuleShape(
  source: string,
  modulePath: string
): void {
  const scan = scanTopLevel(source)
  const pos = scan.exportDefaultPos
  if (pos >= 0) {
    if (source[pos] === '{') return
    const ident = readIdentifier(source, pos)
    if (ident && source[skipSpaces(source, ident.end)] === '(') return
  }
  throw new Error(
    `${modulePath}: an imported route config module must default-export an object literal ` +
      `or a call returning one (e.g. defineConfig({...})). ` +
      `Write the object directly in the module so its build-time fields can be read.`
  )
}
