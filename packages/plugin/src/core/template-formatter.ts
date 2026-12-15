/**
 * 模板格式化器：占位符替换 + 正则缓存 + 框架格式化器
 * @description 两阶段占位符替换机制（__ONO_PLACEHOLDER_N__）防止内容冲突；
 *              正则缓存使用 LruMap（LRU 策略），限制 50 条
 */

import type { CachedRoute } from './contracts'
import { endsWithIdentifierChar, isIdentifierChar, LruMap } from '../utils'
import {
  getReactComponentInfoTemplates,
  getVueComponentInfoTemplates,
  type ComponentInfoTemplates
} from './templates'

interface TemplateFormatParams {
  temp: string
  cachedRoutes: Map<string, CachedRoute>
  cachedFunctions: Map<string, string>
  lazy: boolean
  getComponentInfo: (
    componentName: string,
    relativePath: string
  ) => ComponentInfoTemplates
}

function generateUniquePlaceholder(index: number): string {
  return `__ONO_PLACEHOLDER_${index}__`
}

const PLACEHOLDER_REGEX = /__ONO_PLACEHOLDER_(\d+)__/g

const MAX_REGEX_CACHE_SIZE = 50
const regexCache = new LruMap<string, RegExp>(MAX_REGEX_CACHE_SIZE)

function buildRegexKey(keys: string[]): string {
  return keys.join('|')
}

function getOrCreateRegex(keys: string[]): RegExp {
  const cacheKey = buildRegexKey(keys)
  const cached = regexCache.get(cacheKey)
  if (cached) return cached

  const keyPattern = keys
    .map(r => {
      const escaped = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      // 仅在 key 以单词字符开头/结尾时添加 \b，避免破坏以非单词字符
      // (如组件 key 末尾的 `)`) 结尾的 key 匹配
      const leading = isIdentifierChar(r) ? '\\b' : ''
      const trailing = endsWithIdentifierChar(r) ? '\\b' : ''
      return `(?:"${escaped}"|'${escaped}'|${leading}${escaped}${trailing})`
    })
    .join('|')

  const regex = new RegExp(keyPattern, 'g')
  regexCache.set(cacheKey, regex)
  return regex
}

function formatTemplateCommon({
  temp,
  cachedRoutes,
  cachedFunctions,
  lazy,
  getComponentInfo
}: TemplateFormatParams): string {
  const replacements: Array<{ original: string; value: string }> = []

  for (const [key, value] of cachedRoutes) {
    const info = getComponentInfo(value.componentName, value.path)
    replacements.push({
      original: key,
      value: lazy ? info.lazyComponent! : info.component
    })
  }
  for (const [key, value] of cachedFunctions) {
    replacements.push({ original: key, value })
  }

  if (replacements.length === 0) return temp

  const sorted = replacements.sort(
    (a, b) => b.original.length - a.original.length
  )

  const placeholderMap = new Map<string, string>()
  const originalToPlaceholder = new Map<string, string>()

  for (let i = 0; i < sorted.length; i++) {
    const { original, value } = sorted[i]
    const placeholder = generateUniquePlaceholder(i)
    placeholderMap.set(placeholder, value)
    originalToPlaceholder.set(original, placeholder)
  }

  const regex = getOrCreateRegex(sorted.map(r => r.original))

  const firstPass = temp.replace(regex, match => {
    if (match.startsWith('"') && match.endsWith('"')) {
      const original = match.slice(1, -1)
      return originalToPlaceholder.get(original) || match
    }
    if (match.startsWith("'") && match.endsWith("'")) {
      const original = match.slice(1, -1)
      return originalToPlaceholder.get(original) || match
    }
    return originalToPlaceholder.get(match) || match
  })

  const secondPass = firstPass.replace(
    PLACEHOLDER_REGEX,
    (_, index) =>
      placeholderMap.get(generateUniquePlaceholder(parseInt(index))) || _
  )

  return secondPass
}

/**
 * 按框架的组件信息模板造一个格式化器
 * @description React / Vue 两个导出除注入点外逐字相同（原先两个 5 行函数各写一遍），
 *              这里只保留「怎么格式化」一份实现，差异由注入的 `getComponentInfo` 承担。
 */
const createTemplateFormatter =
  (
    getComponentInfo: (
      componentName: string,
      relativePath: string
    ) => ComponentInfoTemplates
  ) =>
  (
    temp: string,
    cachedRoutes: Map<string, CachedRoute>,
    cachedFunctions: Map<string, string>,
    lazy: boolean
  ): string =>
    formatTemplateCommon({
      temp,
      cachedRoutes,
      cachedFunctions,
      lazy,
      getComponentInfo
    })

export const formatReactTemplate = createTemplateFormatter(
  getReactComponentInfoTemplates
)

export const formatVueTemplate = createTemplateFormatter(
  getVueComponentInfoTemplates
)
