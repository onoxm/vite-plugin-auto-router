import fs from 'node:fs'
import path from 'node:path'
import { logError } from './logger'
import { normalizePathWithWindows } from './path'

const MAX_CACHE_SIZE = 100

interface CacheEntry {
  content: string
  timestamp: number
}

const fileContentCache = new Map<string, CacheEntry>()

export function readFileWithCache(filePath: string): string {
  const normalized = normalizePathWithWindows(path.resolve(filePath))
  const entry = fileContentCache.get(normalized)
  if (entry) {
    entry.timestamp = Date.now()
    return entry.content
  }
  const content = fs.readFileSync(normalized, 'utf-8')
  if (fileContentCache.size >= MAX_CACHE_SIZE) {
    let oldestKey: string | undefined
    let oldestTime = Infinity
    for (const [key, val] of fileContentCache) {
      if (val.timestamp < oldestTime) {
        oldestTime = val.timestamp
        oldestKey = key
      }
    }
    if (oldestKey) {
      fileContentCache.delete(oldestKey)
    }
  }
  fileContentCache.set(normalized, { content, timestamp: Date.now() })
  return content
}

export function clearFileCache(): void {
  fileContentCache.clear()
}

export function invalidateFileCache(filePath: string): void {
  const normalized = normalizePathWithWindows(path.resolve(filePath))
  fileContentCache.delete(normalized)
}

export const deleteFile = (filePath: string) => {
  try {
    if (!fs.existsSync(filePath)) return
    fs.unlinkSync(filePath)
  } catch (err) {
    logError(`Failed to delete file:`, err)
  }
}

export function writeFileSync(filePath: string, content: string): void {
  const dir = path.dirname(filePath)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(filePath, content, 'utf-8')
}

export async function writeFile(
  filePath: string,
  content: string
): Promise<void> {
  const dir = path.dirname(filePath)
  await fs.promises.mkdir(dir, { recursive: true })
  await fs.promises.writeFile(filePath, content, 'utf-8')
}

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.cache',
  '.turbo',
  '.vite',
  '__tests__',
  '__test__',
  'tests',
  'test',
  '.github',
  '.vscode',
  '.idea'
])

function isIgnoredDirectory(name: string): boolean {
  return IGNORED_DIRECTORIES.has(name) || name.startsWith('.')
}

export interface ParsedFilePattern {
  /** 前缀，如 'config'（来自 '*.config.{ts,js}'），无前缀时为 '' */
  prefix: string
  /** 扩展名列表（不含前导点），如 ['ts', 'js'] */
  extensions: string[]
}

/**
 * 解析文件匹配模式的核心实现。
 * 统一支持 '*.config.{ts,js}' / '*config.{ts,js}' / '*.{tsx,jsx}' / '*.config.ts' 等形式。
 * 供 parsePattern / extractIdentifier / extractConfigExtsFromPattern 共用。
 */
export function parseFilePattern(pattern: string): ParsedFilePattern {
  if (typeof pattern !== 'string' || pattern === '') {
    return { prefix: '', extensions: [] }
  }

  // 取最后一个路径段
  const lastSlashIdx = pattern.lastIndexOf('/')
  const basename = lastSlashIdx >= 0 ? pattern.slice(lastSlashIdx + 1) : pattern

  // 找最后一个 '*'
  const starIdx = basename.lastIndexOf('*')
  if (starIdx < 0) return { prefix: '', extensions: [] }

  let afterStar = basename.slice(starIdx + 1)
  // 去掉前导 '.'
  if (afterStar.startsWith('.')) afterStar = afterStar.slice(1)

  // brace 形式：prefix{ext1,ext2}
  const braceMatch = afterStar.match(/^([^{}]*)\{([^}]+)\}$/)
  if (braceMatch) {
    let prefix = braceMatch[1]
    if (prefix.endsWith('.')) prefix = prefix.slice(0, -1)
    const exts = braceMatch[2]
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
    return { prefix, extensions: exts }
  }

  // 无 brace：按最后一个 '.' 分割前缀和扩展名
  const lastDotIdx = afterStar.lastIndexOf('.')
  if (lastDotIdx >= 0) {
    let prefix = afterStar.slice(0, lastDotIdx)
    if (prefix.endsWith('.')) prefix = prefix.slice(0, -1)
    const ext = afterStar.slice(lastDotIdx + 1)
    return { prefix, extensions: ext ? [ext] : [] }
  }

  // 无 '.'：整个 afterStar 作为前缀，无扩展名
  return { prefix: afterStar, extensions: [] }
}

export function parsePattern(pattern: string): { extensions: string[] } {
  const { prefix, extensions } = parseFilePattern(pattern)
  return {
    extensions: extensions.map(ext => (prefix ? `${prefix}.${ext}` : ext))
  }
}

export const extractIdentifier = (pattern: string): string => {
  const { prefix } = parseFilePattern(pattern)
  return prefix ? `.${prefix}.` : '.config.'
}

/**
 * 从 configPattern 中解析出所有匹配的文件扩展名
 * - `** / *.config.ts` → `['.config.ts']`
 * - `** / *.config.{js,ts}` → `['.config.js', '.config.ts']`
 * - `** / *.meta.ts` → `['.meta.ts']`
 * - `** / *.meta.{js,ts}` → `['.meta.js', '.meta.ts']`
 * 用于 HMR：只有当这些扩展名的文件发生变化时才重新生成路由
 */
export function extractConfigExtsFromPattern(pattern: string): string[] {
  const { prefix, extensions } = parseFilePattern(pattern)
  if (extensions.length === 0) return ['.config.js', '.config.ts']
  return extensions.map(ext => (prefix ? `.${prefix}.${ext}` : `.${ext}`))
}

function matchesExtension(
  lowerFilename: string,
  lowerExtensions: string[]
): boolean {
  return lowerExtensions.some(ext => lowerFilename.endsWith('.' + ext))
}

/**
 * 单次目录遍历，同时收集多类文件。
 * 避免对同一目录树做多次 readdirSync。
 *
 * @param cwd 起始目录
 * @param groups 多组扩展名映射: { groupA: ['ts','tsx'], groupB: ['config.ts'] }
 * @returns 按 group key 分组的文件路径数组
 */
export function globSyncMulti<G extends string>(
  cwd: string,
  groups: Record<G, string[]>
): Record<G, string[]> {
  // 预处理：扩展名转小写一次，避免每个文件重复转换
  const lowerGroups = {} as Record<G, string[]>
  for (const key of Object.keys(groups) as G[]) {
    lowerGroups[key] = groups[key].map(e => e.toLowerCase())
  }

  const result: Record<string, string[]> = {}
  for (const key of Object.keys(groups)) {
    result[key] = []
  }

  function scanDir(dir: string) {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true })
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          if (!isIgnoredDirectory(entry.name)) {
            scanDir(fullPath)
          }
        } else if (entry.isFile()) {
          const normalized = normalizePathWithWindows(fullPath)
          const lowerName = entry.name.toLowerCase()
          for (const key of Object.keys(groups) as G[]) {
            if (matchesExtension(lowerName, lowerGroups[key])) {
              result[key].push(normalized)
              break
            }
          }
        }
      }
    } catch (err) {
      // ENOENT（目录不存在）静默忽略：可能是并发删除或软链接断裂
      // 其他错误（如 EACCES 权限不足）需上报，避免用户无感知
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        logError(`Failed to read directory: ${dir}`, err)
      }
    }
  }

  scanDir(cwd)
  return result as Record<G, string[]>
}
