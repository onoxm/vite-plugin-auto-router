/**
 * 虚拟模块类型声明自动注入
 * @description 当启用 virtualModule 模式时，自动在项目的 vite-env.d.ts 中
 *              追加 `/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />`，
 *              让 TypeScript 能识别 `virtual:onoxm-auto-router/{react|vue}` 模块的命名导出。
 *
 *              - 文件存在且已包含 reference → 跳过
 *              - 文件存在但无 reference → 末尾追加一行
 *              - 文件不存在 → 在 src/ 下创建 vite-env.d.ts 并写入 reference
 *
 *              使用同步 fs API：在 Vite 的 configResolved 钩子里同步完成注入，
 *              保证 dev/build 启动后立即可见，tsc 等下游工具不会读到旧状态。
 *              任何异常仅 warn，不抛错，避免阻塞 Vite 启动。
 */
import fs from 'node:fs'
import path from 'node:path'
import { warn } from '../utils'

const REFERENCE_LINE =
  '/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />'

/** 候选文件位置，按优先级排序：Vite 官方模板默认在 src/ 下 */
const CANDIDATE_FILES = ['src/vite-env.d.ts', 'vite-env.d.ts'] as const

/**
 * 查找项目里现有的 vite-env.d.ts
 * 优先 src/vite-env.d.ts（Vite 官方模板默认位置），其次根目录。
 */
function findExistingEnvFile(projectRoot: string): string | null {
  for (const candidate of CANDIDATE_FILES) {
    const fullPath = path.resolve(projectRoot, candidate)
    if (fs.existsSync(fullPath)) return fullPath
  }
  return null
}

/**
 * 在内容里追加 reference 行，保持幂等。
 * 已包含时返回原内容；否则在末尾空一行后追加。
 */
function appendReference(content: string): string {
  if (content.includes(REFERENCE_LINE)) return content
  const trimmed = content.replace(/\s+$/, '')
  const sep = trimmed.length > 0 ? '\n\n' : ''
  return `${trimmed}${sep}${REFERENCE_LINE}\n`
}

/**
 * 确保项目里 vite-env.d.ts 包含虚拟模块类型声明 reference。
 * 仅在 virtualModule 模式且为 TS 项目时由插件调用。
 *
 * @param projectRoot Vite resolvedConfig.root（项目根目录）
 */
export function ensureVirtualModuleTypes(projectRoot: string): void {
  try {
    const existing = findExistingEnvFile(projectRoot)

    if (existing) {
      const raw = fs.readFileSync(existing, 'utf-8')
      if (raw.includes(REFERENCE_LINE)) return
      fs.writeFileSync(existing, appendReference(raw), 'utf-8')
      return
    }

    // 不存在 → 在 src/ 下创建（Vite 官方模板默认位置）
    const target = path.resolve(projectRoot, 'src/vite-env.d.ts')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, `${REFERENCE_LINE}\n`, 'utf-8')
  } catch (err) {
    warn(
      `[onoxm-auto-router] Failed to inject virtual module types into vite-env.d.ts: ${(err as Error).message}`
    )
  }
}
