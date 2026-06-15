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

export const deleteDir = (dirPath: string) => {
  try {
    if (!fs.existsSync(dirPath)) return
    fs.rmSync(dirPath, { recursive: true })
  } catch (error) {
    console.error(`[ono-auto-router] Failed to delete directory:`, error)
  }
}

export async function writeFile(
  filePath: string,
  content: string
): Promise<void> {
  const dir = path.dirname(filePath)
  await fs.promises.mkdir(dir, { recursive: true })
  await fs.promises.writeFile(filePath, content, 'utf-8')
}

export function writeFileSync(filePath: string, content: string): void {
  const dir = path.dirname(filePath)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(filePath, content, 'utf-8')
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
          scanDir(fullPath)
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

function parsePattern(pattern: string): { extensions: string[] } {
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
