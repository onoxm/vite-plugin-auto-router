/**
 * 页面内联配置与独立配置模块
 * @description 负责从页面文件中提取 `routeConfig`、加载页面 import 的独立配置模块，
 *              并把结果交给 `scanner-config-extract` 统一登记。
 */

import fs from 'node:fs'
import path from 'node:path'
import { getRelativeProjectPath, normalizePathWithWindows } from '../utils'
import {
  code,
  isCodeFragment,
  setRouteConfigSpread
} from '../utils/code-fragment'
import {
  parseConfigContent,
  type ParsedConfigResult
} from '../parser/config-parser'
import { readFileWithCache } from '../utils/files'
import {
  DEFAULT_ROUTE_CONFIG_NAME,
  ROUTE_CONFIG_SHAPE_HINT,
  type InlineConfigImport,
  type InlineConfigResult
} from './inline-config'
import {
  addConfigImport,
  clearConfigFileCache,
  type SharedScanContext
} from './scanner-context'
import type { PageConfigBase } from './contracts'
import {
  generateTopLevelDefName,
  registerConfigContent
} from './scanner-config-extract'
import {
  assertConfigModuleShape,
  validateConfigFields,
  warnOnce
} from './scanner-config-validate'

/** 独立配置模块里由插件在构建期消费的字段（其余字段运行时不透明展开） */
const PLUGIN_CONFIG_FIELDS = new Set([
  'path',
  'name',
  'asIndex',
  'type',
  'replacePath'
])

/** 插件内部的路由载体，不允许从独立模块的运行时展开漏进生成产物 */
const INTERNAL_ROUTE_FIELDS = new Set([
  'children',
  'isRoot',
  'isLayout',
  'groupChain',
  'layoutChain',
  'layoutFiles'
])

/**
 * 需要「字段存在」被构建期读取的 React Router 字段
 * @description `applyRouterLazyMode` 依据 key 是否存在切换 lazy 模式；它们不能只靠
 *              Symbol 上的运行时展开。生成产物里改写为对 import 绑定的引用。
 */
const RUNTIME_REFERENCE_FIELDS = [
  'hydrateFallback',
  'hydrateFallbackElement',
  'HydrateFallback'
] as const

const CONFIG_MODULE_EXTS = [
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.mts',
  '.cts'
] as const

export interface ImportedConfigModule {
  /** 模块绝对路径（POSIX 风格） */
  filePath: string
  parsed: ParsedConfigResult
}

/** 组件阶段的加载产物：页面源码 + 提取结果 +（可选）独立配置模块的解析结果 */
export interface ComponentScanPayload {
  source: string
  extraction: InlineConfigResult
  module?: ImportedConfigModule
}

/**
 * 解析页面 import 指向的独立配置模块
 * @description 只支持相对路径与 `@/` 别名（与 `addConfigImport` 的路径改写口径一致）；
 *              解析不到时明确报错，避免静默退化成「没有配置」
 */
function resolveConfigModulePath(
  fromFile: string,
  source: string,
  projectRoot: string
): string | null {
  const specifier = source.trim()
  let base: string
  if (specifier.startsWith('.')) {
    base = path.resolve(path.dirname(fromFile), specifier)
  } else if (specifier.startsWith('@/')) {
    base = path.resolve(projectRoot, 'src', specifier.slice(2))
  } else {
    return null
  }

  const candidates = [base]
  for (const ext of CONFIG_MODULE_EXTS) candidates.push(base + ext)
  for (const ext of CONFIG_MODULE_EXTS) {
    candidates.push(path.join(base, `index${ext}`))
  }
  for (const candidate of candidates) {
    try {
      if (fs.statSync(candidate).isFile()) {
        return normalizePathWithWindows(candidate)
      }
    } catch {
      // 候选不存在：继续尝试下一个
    }
  }
  return null
}

/**
 * 独立配置模块的默认导出必须是「对象字面量」或「返回对象的调用」
 * @description 函数 / 箭头函数导出在运行时展开为空对象，必须在构建期拦下，
 *              否则表现为配置静默失效
 */
/** 读取并解析独立配置模块；同时登记到 HMR 跟踪集合 */
export async function loadImportedConfigModule(
  ctx: SharedScanContext,
  pageFile: string,
  binding: InlineConfigImport
): Promise<ImportedConfigModule> {
  // 构建期字段统一从模块的 default export 读取：命名导出无法确定「哪一个是整份配置」
  const isDefaultBinding =
    binding.kind === 'default' ||
    (binding.kind === 'named' && binding.exported === 'default')
  if (!isDefaultBinding) {
    throw new Error(
      `${pageFile}: "${binding.name}" must import the default export of the config module ` +
        `(use \`import cfg from './detail.route'\`).`
    )
  }

  const modulePath = resolveConfigModulePath(
    pageFile,
    binding.source,
    ctx.projectRoot
  )
  if (!modulePath) {
    throw new Error(
      `${pageFile}: cannot resolve "${binding.source}" used as route config. ` +
        `Use a relative path or the "@/..." alias so its build-time fields can be read.`
    )
  }

  const source = await readFileWithCache(modulePath)
  assertConfigModuleShape(source, modulePath)

  const parsed = parseConfigContent(source)
  if (!parsed) {
    throw new Error(
      `${modulePath}: default export is not a valid route configuration object, skipping.\n` +
        `  ${ROUTE_CONFIG_SHAPE_HINT}`
    )
  }

  ctx.routeConfigModules.add(modulePath)
  return { filePath: modulePath, parsed }
}

/**
 * 为独立模块选择生成文件里的 import 本地名
 * @description 按模块路径派生：同一模块只生成一条 import；不同模块 / 绑定方式冲突时加后缀
 */
function resolveConfigImportName(
  ctx: SharedScanContext,
  modulePath: string,
  binding: InlineConfigImport
): string {
  const moduleRelativePath = getRelativeProjectPath(modulePath, ctx.projectRoot)
  let base = generateTopLevelDefName(moduleRelativePath, 'RouteConfig')
  if (binding.kind === 'named' && binding.exported !== 'default') {
    base += 'Named'
  } else if (binding.kind === 'namespace') {
    base += 'Namespace'
  }

  const targetDir = path.dirname(ctx.targetPath)
  const relativeSource = normalizePathWithWindows(
    path.relative(targetDir, modulePath)
  )
  const expectedSource =
    relativeSource.startsWith('.') || relativeSource.startsWith('/')
      ? relativeSource
      : `./${relativeSource}`

  const imports = Array.from(ctx.cachedConfigImports.values())
  for (let i = 0; i < 100; i++) {
    const candidate = i === 0 ? base : `${base}_${i}`
    const conflict = imports.find(imp => imp.name === candidate)
    if (!conflict) return candidate
    if (
      conflict.source === expectedSource &&
      conflict.kind === binding.kind &&
      (conflict.exported ?? undefined) === (binding.exported ?? undefined)
    ) {
      return candidate
    }
  }
  return `${base}_config`
}

/**
 * 登记独立模块配置：构建期字段进入路由组装，运行时字段以 import 绑定展开
 * @description 生成文件只多一条 import；不内联模块源码，模块被删除时编译期报错
 */
function registerImportedConfig(
  ctx: SharedScanContext,
  filePath: string,
  relativeProjectPath: string,
  configKey: string,
  moduleInfo: ImportedConfigModule,
  binding: InlineConfigImport,
  pagesConfig: Record<string, PageConfigBase>
): void {
  const { parsed, filePath: modulePath } = moduleInfo

  const staticFields: Record<string, unknown> = {}
  for (const field of ['path', 'name', 'asIndex', 'type']) {
    if (!(field in parsed.value)) continue
    const value = parsed.value[field]
    // 先拦「静态不可判定」：否则 validateConfigFields 的类型报错会掩盖真正原因
    if (isCodeFragment(value)) {
      throw new Error(
        `"${field}" in an imported route config must be a static literal: "${modulePath}". ` +
          `The plugin reads it at build time; move dynamic values to a runtime field (e.g. meta).`
      )
    }
    staticFields[field] = value
  }

  const problems = validateConfigFields(parsed.value, modulePath)
  if (problems.length > 0) throw new Error(problems.join('\n'))

  const localName = resolveConfigImportName(ctx, modulePath, binding)
  addConfigImport(
    ctx,
    {
      name: localName,
      source: binding.source,
      kind: binding.kind,
      exported: binding.exported
    },
    path.dirname(filePath),
    relativeProjectPath
  )

  const runtimeKeys = Object.keys(parsed.value).filter(
    key =>
      !PLUGIN_CONFIG_FIELDS.has(key) &&
      !INTERNAL_ROUTE_FIELDS.has(key) &&
      !(RUNTIME_REFERENCE_FIELDS as readonly string[]).includes(key)
  )

  const configData: PageConfigBase = { ...staticFields }
  // 这些字段只关心「有没有」：生成对象里显式引用绑定，值由运行时提供
  for (const field of RUNTIME_REFERENCE_FIELDS) {
    if (field in parsed.value) {
      configData[field] = code(`${localName}[${JSON.stringify(field)}]`)
    }
  }
  if (runtimeKeys.length > 0) {
    const properties = runtimeKeys
      .map(
        key => `${JSON.stringify(key)}: ${localName}[${JSON.stringify(key)}]`
      )
      .join(', ')
    setRouteConfigSpread(configData, `{ ${properties} }`)
  }

  pagesConfig[configKey] = configData
  ctx.cachedConfigs.set(relativeProjectPath, configData)
}

/**
 * 从页面文件提取内联配置并登记
 * @description 形状不符时的处理按「导出名是否用户显式指定」分界：默认名 `routeConfig`
 *              过于常见，按文件告警但不打断构建；自定义名已无歧义，写错就直接报错。
 *              引用本文件顶层定义属于严格 L2 明确禁止的写法，始终报错并给出改法。
 *              独立配置模块写法（import 绑定）由 `registerImportedConfig` 处理。
 */
export function applyInlineConfig(
  ctx: SharedScanContext,
  filePath: string,
  relativeProjectPath: string,
  payload: ComponentScanPayload,
  pagesConfig: Record<string, PageConfigBase>
): void {
  const exportName = ctx.routeConfigName!
  // 文件内容可能已改（routeConfig 被删掉）：先清掉该文件上一轮的配置残留
  clearConfigFileCache(ctx, relativeProjectPath)

  const result = payload.extraction
  if (result.status === 'absent') return

  if (result.status === 'invalid') {
    if (exportName !== DEFAULT_ROUTE_CONFIG_NAME) {
      throw new Error(
        `${filePath}: "${exportName}" is exported but is not a valid route configuration.\n  ${ROUTE_CONFIG_SHAPE_HINT}`
      )
    }
    warnOnce(
      ctx,
      filePath,
      `${filePath}: "${exportName}" is exported but is not a valid route configuration, skipping.\n  ${ROUTE_CONFIG_SHAPE_HINT}`
    )
    return
  }

  if (result.status === 'topLevelRef') {
    const names = result.names.map(name => `"${name}"`).join(', ')
    throw new Error(
      `${filePath}: "${exportName}" references top-level definition(s) ${names}. ` +
        `An inline route config may only use literals, imported bindings, and globals; ` +
        `it cannot reference definitions declared in the same file. Inline the value(s), ` +
        `or move the whole configuration to a separate module and import it.`
    )
  }

  // 内联配置挂在页面组件自身的 key 上（与 pagesComponent 同一套 index 归一规则），
  // 路由组装时先查这个 key，再回落到独立 `*.config.*`
  const inlineKey = `/${ctx.normalizeIndexPath(relativeProjectPath, ctx.isTs)}`

  if (result.status === 'imported') {
    if (!payload.module) {
      throw new Error(
        `${filePath}: failed to load the imported route config module "${result.binding.source}".`
      )
    }
    registerImportedConfig(
      ctx,
      filePath,
      relativeProjectPath,
      inlineKey,
      payload.module,
      result.binding,
      pagesConfig
    )
    return
  }

  // 字段取值非法会让插件静默走错分支，内联配置直接报错
  const problems = validateConfigFields(result.value, filePath)
  if (problems.length > 0) throw new Error(problems.join('\n'))

  registerConfigContent(
    ctx,
    filePath,
    relativeProjectPath,
    inlineKey,
    { value: result.value, imports: result.imports, topLevelDefs: [] },
    pagesConfig
  )
}
