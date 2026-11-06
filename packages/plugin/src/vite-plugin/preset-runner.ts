/**
 * preset 执行器
 * @description 负责 preset 的调用时机、写盘与 reference 注入，把「生成结果」与
 *              「增强包 / 用户产物」解耦：
 *
 *              - 只读生成管道的末端结果（`GenerateRoutesOutput.routes`），不重新解析目录
 *              - 路由元信息指纹未变化时跳过全部 preset（页面内容编辑不触发副作用）
 *              - 写盘前比对内容，避免无意义的 mtime 变化触发 TS Server / Vite 重载
 *              - 任一 preset 抛错或产物冲突时整轮不提交，指纹也不前移，下一轮自动重试
 *
 *              错误语义（dev 记日志 / build 抛错）由调用方决定，本模块只负责抛出。
 */

import fs from 'node:fs'
import path from 'node:path'
import type { GenerateRoutesOutput } from '../core/generator'
import {
  formatRoutesJson,
  formatRoutesPreview,
  logRoutesJson,
  logRoutesPreview
} from '../core/preview'
import { buildRouteManifest, type RouteMeta } from '../core/route-manifest'
import { fingerprintRoutes } from '../core/stable-stringify'
import { resolveEnvFile, resolveTypesDir } from './ensure-virtual-types'
import type { Preset, PresetContext, PresetFile } from './preset'

export interface PresetRunnerOptions {
  presets: Preset | Preset[]
  framework: 'react' | 'vue'
  /** Vite resolvedConfig.root */
  projectRoot: string
  /** 页面目录（相对 projectRoot） */
  pagesDir: string
  /**
   * 类型生成件目录（相对 projectRoot）
   * @description 显式配置优先；省略时按 `pagesDir` 自动探测 `vite-env.d.ts`
   *              所在目录
   */
  typesDir?: string
  /** 虚拟路由模块对应的内部路径 */
  routesFile: string
  /** 预览输出里展示的磁盘路径（绝对路径） */
  routesPath: string
  /**
   * 内置日志输出模式
   * @description 与用户 preset 共用同一道指纹闸门：只有路由元信息变化时才渲染。
   *              传 `null` / 省略表示不输出。
   */
  preview?: 'tree' | 'json' | null
  /** 是否把 preset 返回的 references 注入 vite-env.d.ts */
  injectTypes: boolean
  /**
   * 是否允许产出类型声明文件
   * @description JS 项目（无 `tsconfig.json`）为 `false`：`.d.ts` 产物会被跳过，
   *              避免在无法消费类型的环境里落盘噪音；其余产物不受影响。
   * @default true
   */
  typesEnabled?: boolean
}

export interface PresetRunResult {
  /** 本轮是否真正执行了 preset（指纹未变时为 false） */
  ran: boolean
  /** 本轮路由元信息指纹 */
  fingerprint: string
  /** 本轮路由元信息；未创建执行器或未配置 preset 时为 null */
  meta: RouteMeta | null
}

export interface PresetRunner {
  run(output: GenerateRoutesOutput): Promise<PresetRunResult>
}

/** 归一化为正斜杠，写入 reference 时不出现 Windows 反斜杠 */
const toPosixPath = (value: string): string => value.replace(/\\/g, '/')

const isInside = (root: string, target: string): boolean => {
  const relative = path.relative(root, target)
  return (
    relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
  )
}

/** 读取文件内容；不存在返回 null */
const readIfExists = async (filePath: string): Promise<string | null> => {
  try {
    return await fs.promises.readFile(filePath, 'utf8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw err
  }
}

/**
 * 类型声明文件后缀
 * @description JS 项目跳过这些产物；`.d.mts` / `.d.cts` 同样是纯类型声明
 */
const DECLARATION_FILE_PATTERN = /\.d\.(?:ts|mts|cts)$/i

/**
 * 合并所有 preset 的产物并校验
 * @description 重复输出路径直接报错：两个 preset 争抢同一个文件时，后者静默覆盖
 *              前者会让「配置了却没生效」变得极难排查。
 */
const collectFiles = (
  results: unknown[],
  typesEnabled = true
): PresetFile[] => {
  const files: PresetFile[] = []
  const owners = new Map<string, string>()

  for (const result of results) {
    if (!result || typeof result !== 'object') continue
    const output = result as { files?: unknown }

    if (output.files === undefined) continue
    if (!Array.isArray(output.files)) {
      throw new Error('Preset "files" must be an array.')
    }

    for (const item of output.files) {
      if (!item || typeof item !== 'object') {
        throw new Error('Preset "files" entries must be objects.')
      }
      const { path: filePath, content } = item as Partial<PresetFile>
      if (typeof filePath !== 'string' || filePath.length === 0) {
        throw new Error('Preset file "path" must be a non-empty string.')
      }
      if (typeof content !== 'string') {
        throw new Error(
          `Preset file "${filePath}" must provide string "content".`
        )
      }

      // JS 项目无法消费类型声明：跳过 `.d.ts` 产物，其余文件照常写入
      if (!typesEnabled && DECLARATION_FILE_PATTERN.test(filePath)) continue

      const key = toPosixPath(path.normalize(filePath)).toLowerCase()
      const owner = owners.get(key)
      if (owner !== undefined) {
        throw new Error(
          `Duplicate preset output path "${filePath}": produced by multiple presets.`
        )
      }
      owners.set(key, filePath)
      files.push({ path: filePath, content })
    }
  }

  return files
}

/** 校验输出路径并写盘；内容未变化时跳过 */
const writeFilesIfChanged = async (
  files: PresetFile[],
  projectRoot: string
): Promise<void> => {
  for (const file of files) {
    const absolute = path.resolve(projectRoot, file.path)
    if (!isInside(projectRoot, absolute)) {
      throw new Error(
        `Preset output "${file.path}" is outside the project root.`
      )
    }

    const previous = await readIfExists(absolute)
    if (previous === file.content) continue

    await fs.promises.mkdir(path.dirname(absolute), { recursive: true })
    await fs.promises.writeFile(absolute, file.content, 'utf8')
  }
}

/**
 * 把项目根相对的 reference 路径注入 vite-env.d.ts
 * @description TS 的 `/// <reference path>` 相对于**声明所在文件**解析，因此需要把
 *              项目根相对路径换算成 env 文件目录相对路径。
 */
const injectReferences = (
  references: string[],
  projectRoot: string,
  typesDir: string
): void => {
  if (references.length === 0) return

  const envFile = resolveEnvFile(projectRoot, { typesDir })
  const envDir = path.dirname(envFile)

  const lines: string[] = []
  for (const reference of references) {
    if (typeof reference !== 'string' || reference.length === 0) {
      throw new Error('Preset "references" entries must be non-empty strings.')
    }

    const absolute = path.resolve(projectRoot, reference)
    if (!isInside(projectRoot, absolute)) {
      throw new Error(
        `Preset reference "${reference}" is outside the project root.`
      )
    }

    let relative = toPosixPath(path.relative(envDir, absolute))
    // 只认 './' / '../' 前缀：`.onoxm/x.d.ts` 这类以点开头的相对路径
    // 也需要补 './'，否则产出非规范的 `.onoxm/...` 形态
    if (!relative.startsWith('./') && !relative.startsWith('../')) {
      relative = `./${relative}`
    }
    lines.push(`/// <reference path="${relative}" />`)
  }

  const raw = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : ''
  const missing = lines.filter(line => !raw.includes(line))
  if (missing.length === 0) return

  const trimmed = raw.replace(/\s+$/, '')
  const separator = trimmed.length > 0 ? '\n\n' : ''
  const content = `${trimmed}${separator}${missing.join('\n')}\n`

  fs.mkdirSync(path.dirname(envFile), { recursive: true })
  fs.writeFileSync(envFile, content, 'utf8')
}

/**
 * 创建 preset 执行器
 * @description 指纹状态保存在闭包内，与插件实例同生命周期：dev server 重启后
 *              `lastFingerprint` 复位，首次生成一定会执行 preset。
 */
export const createPresetRunner = (
  options: PresetRunnerOptions
): PresetRunner => {
  const presets = Array.isArray(options.presets)
    ? options.presets
    : [options.presets]
  let lastFingerprint: string | null = null

  return {
    async run(output) {
      const previewMode = options.preview ?? null
      if (presets.length === 0 && !previewMode) {
        return { ran: false, fingerprint: '', meta: null }
      }

      const manifest = buildRouteManifest({
        routes: output.routes,
        config: output.config,
        cachedRoutes: output.cachedRoutes
      })
      const fingerprint = fingerprintRoutes(manifest.routes)

      if (fingerprint === lastFingerprint) {
        return { ran: false, fingerprint, meta: manifest.meta }
      }

      // 内置日志与 preset 同步闸门：只有路由元信息变化时才输出，
      // 渲染函数与旧 `log` 选项共用，保证内容一致
      if (previewMode === 'tree') {
        logRoutesPreview(
          formatRoutesPreview(output.routes, output.config, {
            cachedRoutes: output.cachedRoutes,
            cachedConfigImports: output.cachedConfigImports,
            routesPath: options.routesPath
          })
        )
      } else if (previewMode === 'json') {
        logRoutesJson(
          formatRoutesJson(output.routes, output.config, {
            cachedRoutes: output.cachedRoutes,
            cachedConfigImports: output.cachedConfigImports,
            routesPath: options.routesPath
          })
        )
      }

      const typesDir =
        options.typesDir ??
        resolveTypesDir(options.projectRoot, { pagesDir: options.pagesDir })

      const context: PresetContext = {
        framework: options.framework,
        projectRoot: options.projectRoot,
        pagesDir: options.pagesDir,
        // 生成件与 vite-env.d.ts 同目录：自动落在 tsconfig include 范围内
        typesDir,
        routesFile: options.routesFile,
        ...manifest
      }

      // 顺序执行：多个 preset 按配置顺序生效，产物冲突才能稳定复现
      const results: unknown[] = []
      for (const preset of presets) {
        results.push((await preset(context)) ?? {})
      }

      await writeFilesIfChanged(
        collectFiles(results, options.typesEnabled ?? true),
        options.projectRoot
      )

      if (options.injectTypes && (options.typesEnabled ?? true)) {
        const references = results.flatMap(result => {
          const value = (result as { references?: unknown }).references
          return Array.isArray(value) ? (value as string[]) : []
        })
        injectReferences(references, options.projectRoot, typesDir)
      }

      // 全部成功后才前移指纹：中途失败时下一轮还会重试
      lastFingerprint = fingerprint
      return { ran: true, fingerprint, meta: manifest.meta }
    }
  }
}
