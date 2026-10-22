/**
 * 虚拟模块类型声明自动注入
 * @description 在 `vite-env.d.ts` 里写入
 *              `/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />`，
 *              让 TypeScript 认识 `virtual:onoxm-auto-router/{react|vue}` 的命名导出。
 *
 *              这一行是**基础能力**，不依赖任何生成文件：未配置 `preset` 的项目
 *              得到与之前完全一致的行为，项目里不会多出额外文件。增强包则把模块
 *              增强写在 `vite-env.d.ts` 同目录的 `onoxm-auto-router.d.ts` —— 该目录
 *              在 `tsconfig.include` 内，不需要额外的 path 引用。
 *
 *              使用同步 fs API：在 Vite 的 configResolved 钩子里同步完成注入，
 *              保证 dev/build 启动后立即可见，tsc 等下游工具不会读到旧状态。
 *              任何异常仅 warn，不抛错，避免阻塞 Vite 启动。
 */
import fs from 'node:fs'
import path from 'node:path'
import { warn } from '../utils'

const TYPES_REFERENCE =
  '/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />'

/** 候选 env 文件位置，按优先级排序：Vite 官方模板默认在 src/ 下 */
const CANDIDATE_FILES = ['src/vite-env.d.ts', 'vite-env.d.ts'] as const

/**
 * 查找项目里现有的 vite-env.d.ts
 * 优先 src/vite-env.d.ts（Vite 官方模板默认位置），其次根目录。
 */
export function resolveEnvFile(projectRoot: string): string {
  for (const candidate of CANDIDATE_FILES) {
    const fullPath = path.resolve(projectRoot, candidate)
    if (fs.existsSync(fullPath)) return fullPath
  }
  return path.resolve(projectRoot, 'src/vite-env.d.ts')
}

/**
 * 类型生成件所在目录（相对 `projectRoot`，项目根返回空串）
 * @description 与 `vite-env.d.ts` 同目录 —— 该文件必然在 `tsconfig.include`
 *              覆盖范围内，因此生成件无需任何 path 引用即可被 TS 看到。
 */
export function resolveTypesDir(projectRoot: string): string {
  const relative = path
    .relative(projectRoot, path.dirname(resolveEnvFile(projectRoot)))
    .replace(/\\/g, '/')
  return relative === '.' ? '' : relative
}

/** 追加缺失的 types 引用；已存在时保持内容不变（幂等） */
function ensureTypesReference(envFile: string): void {
  const raw = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf-8') : ''
  if (raw.includes(TYPES_REFERENCE)) return

  const trimmed = raw.replace(/\s+$/, '')
  const separator = trimmed.length > 0 ? '\n\n' : ''
  fs.mkdirSync(path.dirname(envFile), { recursive: true })
  fs.writeFileSync(
    envFile,
    `${trimmed}${separator}${TYPES_REFERENCE}\n`,
    'utf-8'
  )
}

/**
 * 确保 `vite-env.d.ts` 里包含虚拟模块类型引用。
 * TS 项目时由插件在 configResolved 中调用。
 *
 * @param projectRoot Vite resolvedConfig.root（项目根目录）
 */
export function ensureVirtualModuleTypes(projectRoot: string): void {
  try {
    ensureTypesReference(resolveEnvFile(projectRoot))
  } catch (err) {
    warn(`Failed to inject virtual module types: ${(err as Error).message}`)
  }
}
