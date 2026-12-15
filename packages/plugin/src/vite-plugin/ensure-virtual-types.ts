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
 *              位置解析：显式 `typesDir` 优先；未配置时从 `pagesDir` 逐级向上查找
 *              最近的 `vite-env.d.ts`，再回退 `src/`、根目录；都不存在时有 `src/`
 *              则创建 `src/vite-env.d.ts`，否则创建根目录 `vite-env.d.ts`。只按固定
 *              两级候选探测会漏掉 Electron / monorepo 等 `vite-env.d.ts` 不在 `src/`
 *              根的布局，进而在错误位置新建一个重复的 env 文件。
 *
 *              引用必须写在文件头：三斜线指令只在其前面没有任何语句/声明时才生效，
 *              追加到文件末尾（如 Unocss 项目里的 `declare module 'virtual:uno.css'`
 *              之后）会被 TypeScript 当成普通注释，等于没注入。
 *
 *              使用同步 fs API：在 Vite 的 configResolved 钩子里同步完成注入，
 *              保证 dev/build 启动后立即可见，tsc 等下游工具不会读到旧状态。
 *              注入本身的任何异常仅 warn，不抛错，避免阻塞 Vite 启动；但 `typesDir`
 *              越出项目根属于配置错误，由 `resolveTypesDir` 直接抛出。
 */
import fs from 'node:fs'
import path from 'node:path'
import { formatPagesDir, normalizePathWithWindows, warn } from '../utils'

const TYPES_REFERENCE =
  '/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />'

const ENV_FILE_NAME = 'vite-env.d.ts'

/** 探测失败时的候选位置，按优先级排序：Vite 官方模板默认在 src/ 下 */
const CANDIDATE_FILES = ['src/vite-env.d.ts', 'vite-env.d.ts'] as const

/** 类型文件定位选项 */
export interface TypesLocationOptions {
  /** 页面目录（相对项目根）；自动探测时从它开始逐级向上查找 */
  pagesDir?: string
  /** 显式指定的类型目录（相对项目根）；提供时优先于自动探测 */
  typesDir?: string
}

const isInsideProject = (projectRoot: string, target: string): boolean => {
  const relative = path.relative(projectRoot, target)
  return (
    relative === '' ||
    (!relative.startsWith('..') && !path.isAbsolute(relative))
  )
}

/**
 * 显式 `typesDir` 归一化为项目根相对路径
 * @description 越出项目根时直接报错：写到 `tsconfig.include` 之外的类型文件
 *              不会被 TypeScript 看到，静默忽略会让「配置了却没生效」极难排查。
 */
const resolveConfiguredTypesDir = (
  projectRoot: string,
  typesDir: string
): string => {
  const absolute = path.resolve(projectRoot, formatPagesDir(typesDir))
  if (!isInsideProject(projectRoot, absolute)) {
    throw new Error(
      `"typesDir" option must stay inside the project root: ${typesDir}`
    )
  }

  const relative = normalizePathWithWindows(
    path.relative(projectRoot, absolute)
  )
  return relative === '.' ? '' : relative
}

/** 从页面目录逐级向上查找已存在的 `vite-env.d.ts`（最近的一层优先） */
const findEnvFileUpwards = (
  projectRoot: string,
  pagesDir: string
): string | null => {
  let current = path.resolve(projectRoot, formatPagesDir(pagesDir))

  while (isInsideProject(projectRoot, current)) {
    const candidate = path.join(current, ENV_FILE_NAME)
    if (fs.existsSync(candidate)) return candidate
    if (current === projectRoot) break
    current = path.dirname(current)
  }

  return null
}

/**
 * 查找项目里现有的 `vite-env.d.ts`
 * @description 显式 `typesDir` 优先；否则从 `pagesDir` 向上查找，再回退
 *              `src/vite-env.d.ts` / 根目录；都不存在时落在 `src/`。
 */
export function resolveEnvFile(
  projectRoot: string,
  options: TypesLocationOptions = {}
): string {
  const { pagesDir, typesDir } = options

  if (typesDir !== undefined) {
    const configuredDir = resolveConfiguredTypesDir(projectRoot, typesDir)
    return path.resolve(projectRoot, configuredDir, ENV_FILE_NAME)
  }

  if (pagesDir) {
    const found = findEnvFileUpwards(projectRoot, pagesDir)
    if (found) return found
  }

  for (const candidate of CANDIDATE_FILES) {
    const fullPath = path.resolve(projectRoot, candidate)
    if (fs.existsSync(fullPath)) return fullPath
  }

  // 兜底：有 src/ 目录就沿用 Vite 模板布局，否则落到项目根 —— 扁平项目
  // （index.html / main.ts 直接在根目录）凭空创建 src/ 反而是噪音
  const srcDir = path.resolve(projectRoot, 'src')
  const hasSrcDir = fs.existsSync(srcDir) && fs.statSync(srcDir).isDirectory()

  return hasSrcDir
    ? path.join(srcDir, ENV_FILE_NAME)
    : path.join(projectRoot, ENV_FILE_NAME)
}

/**
 * 类型生成件所在目录（相对 `projectRoot`，项目根返回空串）
 * @description 与 `vite-env.d.ts` 同目录 —— 该文件必然在 `tsconfig.include`
 *              覆盖范围内，因此生成件无需任何 path 引用即可被 TS 看到。
 */
export function resolveTypesDir(
  projectRoot: string,
  options: TypesLocationOptions = {}
): string {
  const relative = normalizePathWithWindows(
    path.relative(
      projectRoot,
      path.dirname(resolveEnvFile(projectRoot, options))
    )
  )
  return relative === '.' ? '' : relative
}

/**
 * 确保 types 引用位于文件头；内容不变时不写盘（幂等）
 * @description 三斜线指令只在前面没有语句/声明时生效，因此引用固定在 BOM 之后的第一行：
 *              - 文件里没有该行：插到头部；
 *              - 已有但位置在语句之后（如 `declare module 'virtual:uno.css'` 之后）：
 *                先从原位置移除，再写到头部 —— 否则旧文件永远不生效。
 */
function ensureTypesReference(envFile: string): void {
  const raw = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf-8') : ''
  const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : ''
  const body = raw.slice(bom.length)

  const remaining = body
    .split('\n')
    .filter(line => line.trim() !== TYPES_REFERENCE)
  const next = `${bom}${TYPES_REFERENCE}\n${remaining.join('\n')}`
  if (next === raw) return

  fs.mkdirSync(path.dirname(envFile), { recursive: true })
  fs.writeFileSync(envFile, next, 'utf-8')
}

/**
 * 确保 `vite-env.d.ts` 里包含虚拟模块类型引用。
 * TS 项目时由插件在 configResolved 中调用。
 *
 * @param projectRoot Vite resolvedConfig.root（项目根目录）
 * @param options 定位选项；传入 `typesDir` 时优先使用该目录
 */
export function ensureVirtualModuleTypes(
  projectRoot: string,
  options: TypesLocationOptions = {}
): void {
  try {
    ensureTypesReference(resolveEnvFile(projectRoot, options))
  } catch (err) {
    warn(`Failed to inject virtual module types: ${(err as Error).message}`)
  }
}
