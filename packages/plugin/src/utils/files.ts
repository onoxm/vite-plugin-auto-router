import fs from 'node:fs'
import path from 'node:path'
import * as templates from '../templates-compiled/index.js'
import { normalizePathWithWindows } from './path'

export const deleteFile = (filePath: string) => {
  try {
    if (!fs.existsSync(filePath)) return
    fs.unlinkSync(filePath)
  } catch (error) {
    console.error('删除文件失败:', error)
  }
}

export const deleteDir = (dirPath: string) => {
  try {
    if (!fs.existsSync(dirPath)) return
    fs.rmSync(dirPath, { recursive: true })
  } catch (error) {
    console.error('删除目录失败:', error)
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

export function extractIdentifier(pattern: string): string {
  if (typeof pattern !== 'string' || pattern === '') {
    return '.config.'
  }
  const afterStar = pattern.match(/\*\*\/\*\.(.*)$/)?.[1]
  if (!afterStar) return '.config.'
  let identifier: string
  const braceIndex = afterStar.indexOf('{')
  if (braceIndex !== -1) {
    identifier = afterStar.slice(0, braceIndex).replace(/\.$/, '')
  } else {
    const lastDotIndex = afterStar.lastIndexOf('.')
    identifier =
      lastDotIndex !== -1 ? afterStar.slice(0, lastDotIndex) : afterStar
  }
  if (!identifier) return '.config.'
  return `.${identifier}.`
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

type TemplateData = Record<string, unknown>

const render = (template: string, data: TemplateData = {}): string => {
  const keys = Object.keys(data)
  const values = Object.values(data)

  let funcBody = "let __result = '';\n"
  let lastIndex = 0
  let match: RegExpExecArray | null
  const regex = /<%(?!%)(?:(=|-)?\s*)?([\s\S]*?)\s*%>/g

  while ((match = regex.exec(template)) !== null) {
    const [, type, code] = match
    if (match.index > lastIndex) {
      const text = template.slice(lastIndex, match.index)
      funcBody += `__result += ${JSON.stringify(text)};\n`
    }
    if (type === '=') {
      funcBody += `__result += (${code});\n`
    } else if (type === '-') {
      funcBody += `__result += (${code});\n`
    } else {
      funcBody += `${code}\n`
    }
    lastIndex = regex.lastIndex
  }

  if (lastIndex < template.length) {
    const text = template.slice(lastIndex)
    funcBody += `__result += ${JSON.stringify(text)};\n`
  }

  funcBody += 'return __result;'

  try {
    const func = new Function(...keys, funcBody)
    return func(...values)
  } catch (error) {
    throw new Error(
      `Template render error: ${(error as Error).message}\nTemplate:\n${template}`
    )
  }
}

type TemplateKey = keyof typeof templates

export const renderTemplate = (
  templatePath: string,
  data: TemplateData = {}
): string => {
  const templateKey = templatePath
    .replace(/\.ejs$/, '')
    .replace(/\//g, '_')
    .replace(/[^a-zA-Z0-9_]/g, '') as TemplateKey

  const template = templates[templateKey]

  if (!template) {
    throw new Error(
      `Template not found: ${templatePath} (looking for key: ${templateKey})`
    )
  }

  return render(template, data)
}
