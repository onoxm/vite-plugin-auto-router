/**
 * 项目格式化工具检测和调用
 * @description 检测项目中的 Prettier、Biome、Oxfmt 并优先使用它们
 */
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

/**
 * 格式化工具类型
 */
export type FormatterType = 'prettier' | 'biome' | 'oxfmt' | 'none'

/**
 * 检测项目中可用的格式化工具
 * @param projectRoot - 项目根目录
 * @returns 可用的格式化工具类型
 */
export function detectFormatter(projectRoot: string): FormatterType {
  // 检查配置文件
  const configFiles = {
    prettier: [
      '.prettierrc',
      '.prettierrc.json',
      '.prettierrc.yaml',
      '.prettierrc.yml',
      '.prettierrc.js',
      '.prettierrc.cjs',
      '.prettierrc.toml',
      'prettier.config.js',
      'prettier.config.cjs'
    ],
    biome: ['biome.json', 'biome.jsonc'],
    oxfmt: ['.oxcrc.json', 'oxlint.config.json']
  }

  // 按优先级检查配置文件
  const checkConfig = (configs: string[]) =>
    configs.some(config => fs.existsSync(path.join(projectRoot, config)))

  if (checkConfig(configFiles.prettier)) return 'prettier'
  if (checkConfig(configFiles.biome)) return 'biome'
  if (checkConfig(configFiles.oxfmt)) return 'oxfmt'

  // 检查 package.json 中的依赖
  const pkgPath = path.join(projectRoot, 'package.json')
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))
      const allDeps = {
        ...pkg.dependencies,
        ...pkg.devDependencies,
        ...pkg.peerDependencies
      }

      if (allDeps.prettier) return 'prettier'
      if (allDeps['@biomejs/biome']) return 'biome'
      if (allDeps.oxlint || allDeps.oxfmt) return 'oxfmt'
    } catch {
      // 读取失败，继续
    }
  }

  return 'none'
}

/**
 * 使用 Prettier 格式化代码
 * @param filePath - 文件路径
 * @param code - 代码内容
 * @returns 格式化后的代码，失败返回 undefined
 */
function formatWithPrettier(
  filePath: string,
  code: string
): string | undefined {
  try {
    const args = ['--stdin-filepath', filePath, '--plugin-search-dir=.']
    const result = execSync('npx prettier ' + args.join(' '), {
      input: code,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'ignore']
    })
    return result
  } catch {
    // Prettier 失败，返回 undefined
    return undefined
  }
}

/**
 * 使用 Biome 格式化代码
 * @param filePath - 文件路径
 * @param code - 代码内容
 * @returns 格式化后的代码，失败返回 undefined
 */
function formatWithBiome(filePath: string, code: string): string | undefined {
  try {
    const args = ['format', '--stdin-file-path', filePath, '--write']
    const result = execSync('npx @biomejs/biome ' + args.join(' '), {
      input: code,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'ignore']
    })
    return result
  } catch {
    // Biome 失败，返回 undefined
    return undefined
  }
}

/**
 * 使用 Oxfmt 格式化代码
 * @param filePath - 文件路径
 * @param code - 代码内容
 * @returns 格式化后的代码，失败返回 undefined
 */
function formatWithOxfmt(filePath: string, code: string): string | undefined {
  try {
    const args = ['format', '--stdin', filePath]
    const result = execSync('npx oxfmt ' + args.join(' '), {
      input: code,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'ignore']
    })
    return result
  } catch {
    // Oxfmt 失败，返回 undefined
    return undefined
  }
}

/**
 * 尝试使用项目的格式化工具格式化代码
 * @param filePath - 文件路径
 * @param code - 代码内容
 * @param projectRoot - 项目根目录
 * @returns 格式化后的代码，失败返回 undefined
 */
export function tryFormatWithProject(
  filePath: string,
  code: string,
  projectRoot: string
): string | undefined {
  const formatter = detectFormatter(projectRoot)

  if (formatter === 'prettier') {
    return formatWithPrettier(filePath, code)
  }
  if (formatter === 'biome') {
    return formatWithBiome(filePath, code)
  }
  if (formatter === 'oxfmt') {
    return formatWithOxfmt(filePath, code)
  }

  return undefined
}
