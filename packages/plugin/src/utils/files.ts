import fs from 'node:fs'
import path from 'node:path'
import { LruMap } from './lru-map'
import { logError, warn } from './logger'
import { normalizePathWithWindows } from './path'

const MAX_CACHE_SIZE = 100

const fileContentCache = new LruMap<string, string>(MAX_CACHE_SIZE)

export async function readFileWithCache(filePath: string): Promise<string> {
  const normalized = normalizePathWithWindows(path.resolve(filePath))
  const cached = fileContentCache.get(normalized)
  if (cached !== undefined) return cached
  const content = await fs.promises.readFile(normalized, 'utf-8')
  fileContentCache.set(normalized, content)
  return content
}

export function clearFileCache(): void {
  fileContentCache.clear()
  // 目录跳过提示的去重集合一并清空：清缓存语义上是「回到初始状态」，
  // 测试也需要在同一进程内重复验证提示行为
  warnedIgnoredDirectories.clear()
}

export function invalidateFileCache(filePath: string): void {
  const normalized = normalizePathWithWindows(path.resolve(filePath))
  fileContentCache.delete(normalized)
}

/**
 * 依赖 / VCS / 编辑器目录 —— 跳过它们没有任何歧义，不需要提示
 */
const ALWAYS_IGNORED_DIRECTORIES = [
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  '.github',
  '.vscode',
  '.idea'
] as const

/**
 * 构建产物 / 测试目录 —— 名字与「页面」语义无关，被跳过时**完全静默**：
 * 用户把验收页放进 `views/test/` 时，路由会凭空消失且没有任何日志。
 * 命中的目录因此会被收集起来提示一次（见 `warnSkippedDirectories`）。
 */
const CONTENT_UNRELATED_DIRECTORIES = [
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
  'test'
] as const

const IGNORED_DIRECTORIES = new Set<string>([
  ...ALWAYS_IGNORED_DIRECTORIES,
  ...CONTENT_UNRELATED_DIRECTORIES
])

/**
 * 跳过时会提示的目录名
 * @description 从上面那份清单**派生**，不另设维护点：带 `.` 前缀的目录按
 *              「隐藏目录」的通用约定处理（用户不会把页面放进去），其余才提示。
 */
const NOTICEABLE_IGNORED_DIRECTORIES = new Set<string>(
  CONTENT_UNRELATED_DIRECTORIES.filter(name => !name.startsWith('.'))
)

function isIgnoredDirectory(name: string): boolean {
  return IGNORED_DIRECTORIES.has(name) || name.startsWith('.')
}

/** 已提示过的被忽略目录（归一化绝对路径），避免每次 HMR 重建都刷同样的日志 */
const warnedIgnoredDirectories = new Set<string>()

/**
 * 提示因目录名规则被跳过的目录
 * @description 只提示「内容无关名字」那一批（`test` / `build` / `dist` …），
 *              `node_modules` 这类跳过是显然的、不提示；同一路径只提示一次。
 */
function warnSkippedDirectories(dirs: string[]): void {
  const fresh = dirs.filter(dir => !warnedIgnoredDirectories.has(dir))
  if (fresh.length === 0) return
  for (const dir of fresh) warnedIgnoredDirectories.add(dir)
  warn(
    `Skipped ${fresh.length} director${
      fresh.length === 1 ? 'y' : 'ies'
    } by name: ${fresh.join(
      ', '
    )}. These directory names are always ignored — rename them if they contain pages.`
  )
}

/**
 * `parseFilePattern` 的返回值
 * @description 仅本模块使用（消费方是下方三个导出函数），故不导出 —— 与 P8-D1/D2 同口径。
 */
interface ParsedFilePattern {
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
function parseFilePattern(pattern: string): ParsedFilePattern {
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
 * 避免对同一目录树做多次 readdir。
 *
 * @param cwd 起始目录
 * @param groups 多组扩展名映射: { groupA: ['ts','tsx'], groupB: ['config.ts'] }
 * @returns 按 group key 分组的文件路径数组
 */
export async function globMulti<G extends string>(
  cwd: string,
  groups: Record<G, string[]>
): Promise<Record<G, string[]>> {
  // 分组 key 只算一次：原先在预处理、结果初始化、文件分组三处各算一遍
  const groupKeys = Object.keys(groups) as G[]

  // 预处理：扩展名转小写一次，避免每个文件重复转换
  const lowerGroups = {} as Record<G, string[]>
  for (const key of groupKeys) {
    lowerGroups[key] = groups[key].map(e => e.toLowerCase())
  }

  const result: Record<string, string[]> = {}
  for (const key of groupKeys) {
    result[key] = []
  }

  /** 因目录名规则被跳过的目录（只收会提示的那批），扫描结束后统一提示一次 */
  const skippedDirs: string[] = []

  async function scanDir(dir: string) {
    try {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true })
      const subDirPromises: Promise<void>[] = []
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          if (!isIgnoredDirectory(entry.name)) {
            subDirPromises.push(scanDir(fullPath))
          } else if (NOTICEABLE_IGNORED_DIRECTORIES.has(entry.name)) {
            skippedDirs.push(normalizePathWithWindows(fullPath))
          }
        } else if (entry.isFile()) {
          const normalized = normalizePathWithWindows(fullPath)
          const lowerName = entry.name.toLowerCase()
          for (const key of groupKeys) {
            if (matchesExtension(lowerName, lowerGroups[key])) {
              result[key].push(normalized)
              break
            }
          }
        }
      }
      await Promise.all(subDirPromises)
    } catch (err) {
      // ENOENT（目录不存在）静默忽略：可能是并发删除或软链接断裂
      // 其他错误（如 EACCES 权限不足）需上报，避免用户无感知
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        logError(`Failed to read directory: ${dir}`, err)
      }
    }
  }

  await scanDir(cwd)
  warnSkippedDirectories(skippedDirs)

  // 排序：结果顺序必须与 readdir 的返回顺序解耦。生成流程遇到同名组件时用
  // `_1` 后缀区分（generateUniqueComponentName），谁拿裸名取决于处理顺序，
  // 而 Node 并未承诺 readdir 有序 —— 顺序一变，产物就会出现无意义差异
  // （虚拟模块无谓重载、跨机器快照断言漂移）。
  for (const key of Object.keys(result)) {
    result[key].sort()
  }

  return result as Record<G, string[]>
}
