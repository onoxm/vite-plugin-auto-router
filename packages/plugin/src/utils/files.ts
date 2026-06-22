import fs from 'node:fs'
import path from 'node:path'
import { normalizePathWithWindows } from './path'

export const deleteFile = (filePath: string) => {
  try {
    if (!fs.existsSync(filePath)) return
    fs.unlinkSync(filePath)
  } catch (error) {
    console.error(`[ono-auto-router] Failed to delete file:`, error)
  }
}

export function writeFileSync(filePath: string, content: string): void {
  const dir = path.dirname(filePath)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(filePath, content, 'utf-8')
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

export function globSync(pattern: string, cwd: string): string[] {
  const results: string[] = []
  const { extensions } = parsePattern(pattern)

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
          if (matchesExtension(entry.name, extensions)) {
            results.push(normalizePathWithWindows(fullPath))
          }
        }
      }
    } catch {}
  }

  scanDir(cwd)
  return results
}

export function parsePattern(pattern: string): { extensions: string[] } {
  const extMatch = pattern.match(/\{([^}]+)\}/)
  let extensions: string[] = []
  if (extMatch) {
    extensions = extMatch[1].split(',')
  } else {
    const ext = path.extname(pattern)
    if (ext) {
      extensions = [ext.slice(1)]
    }
  }
  return { extensions }
}

function matchesExtension(filename: string, extensions: string[]): boolean {
  const ext = path.extname(filename).slice(1)
  return extensions.includes(ext)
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
          for (const key of Object.keys(groups) as G[]) {
            if (matchesExtension(entry.name, groups[key])) {
              result[key].push(normalized)
              break
            }
          }
        }
      }
    } catch {}
  }

  scanDir(cwd)
  return result as Record<G, string[]>
}
