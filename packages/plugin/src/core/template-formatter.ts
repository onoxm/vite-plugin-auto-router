/**
 * 模板格式化器：占位符替换 + 正则缓存 + 框架格式化器
 * @description 两阶段占位符替换机制（__ONO_PLACEHOLDER_N__）防止内容冲突；
 *              正则缓存使用 LRU 策略，限制 50 条
 */

import type { CachedRoute } from './scanner'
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

interface RegexCacheEntry {
  regex: RegExp
  keys: string[]
  timestamp: number
}

const regexCache = new Map<string, RegexCacheEntry>()
const MAX_REGEX_CACHE_SIZE = 50

function buildRegexKey(keys: string[]): string {
  return keys.join('|')
}

function getOrCreateRegex(keys: string[]): RegExp {
  const cacheKey = buildRegexKey(keys)
  const cached = regexCache.get(cacheKey)

  if (cached) {
    cached.timestamp = Date.now()
    return cached.regex
  }

  if (regexCache.size >= MAX_REGEX_CACHE_SIZE) {
    let oldestKey: string | undefined
    let oldestTime = Infinity
    for (const [key, val] of regexCache) {
      if (val.timestamp < oldestTime) {
        oldestTime = val.timestamp
        oldestKey = key
      }
    }
    if (oldestKey) {
      regexCache.delete(oldestKey)
    }
  }

  const keyPattern = keys
    .map(r => {
      const escaped = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      // 仅在 key 以单词字符开头/结尾时添加 \b，避免破坏以非单词字符
      // (如组件 key 末尾的 `)`) 结尾的 key 匹配
      const leading = /^[a-zA-Z0-9_$]/.test(r) ? '\\b' : ''
      const trailing = /[a-zA-Z0-9_$]$/.test(r) ? '\\b' : ''
      return `(?:"${escaped}"|'${escaped}'|${leading}${escaped}${trailing})`
    })
    .join('|')

  const regex = new RegExp(keyPattern, 'g')
  regexCache.set(cacheKey, { regex, keys, timestamp: Date.now() })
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

export const formatReactTemplate = (
  temp: string,
  cachedRoutes: Map<string, CachedRoute>,
  cachedFunctions: Map<string, string>,
  lazy: boolean
): string => {
  return formatTemplateCommon({
    temp,
    cachedRoutes,
    cachedFunctions,
    lazy,
    getComponentInfo: getReactComponentInfoTemplates
  })
}

export const formatVueTemplate = (
  temp: string,
  cachedRoutes: Map<string, CachedRoute>,
  cachedFunctions: Map<string, string>,
  lazy: boolean
): string => {
  return formatTemplateCommon({
    temp,
    cachedRoutes,
    cachedFunctions,
    lazy,
    getComponentInfo: getVueComponentInfoTemplates
  })
}
