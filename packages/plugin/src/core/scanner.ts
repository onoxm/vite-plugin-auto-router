import fs from 'node:fs'
import path from 'node:path'
import {
  ensureTrailingCommaInSingleGeneric,
  extractIdentifier,
  generateComponentName,
  generateUniqueComponentName,
  getDefaultExportContent,
  getRelativePath,
  getRelativeProjectPath,
  globMulti,
  hasDefaultExport,
  isIdentifierChar,
  normalizePathWithWindows,
  parsePattern,
  scanWithState,
  warn
} from '../utils'
import { isCodeFragment } from '../utils/code-fragment'
import { readFileWithCache } from '../utils/files'
import {
  convertFunctionToArrow,
  minifyFunctionSource
} from '../utils/minify-function'
// 单用一个子模块时直引（barrel 会放大依赖图，见 P3-1 / 结论 #15）
import { isWhitespaceChar } from '../utils/string-scanner'
import {
  DEFAULT_ROUTE_CONFIG_NAME,
  extractInlineRouteConfig,
  ROUTE_CONFIG_SHAPE_HINT
} from './inline-config'

export interface PageConfigBase {
  type?: 'single' | 'wrap'
  replacePath?: string
  /**
   * 把这个**叶子**页面下推为其自身 path 下的 index 子路由
   * @description 语义见 `page-config-type.ts` 的 `REACT_PAGE_CONFIG_TYPE` /
   *              `VUE_PAGE_CONFIG_TYPE`。此处登记只为让内部读取处有类型，
   *              写进布局配置或与 `type: 'wrap'` 同时出现会报错。
   */
  asIndex?: boolean
  /**
   * 路由名
   * @description 默认取最终路径；显式配置时覆盖默认值。所有路由名（派生 ∪ 显式）
   *              必须全局唯一，重复会在生成期报错。
   */
  name?: string
  [key: string]: unknown
}

export interface CachedRoute {
  path: string
  componentName: string
  /**
   * React Router lazy 模式标记。
   * - 'router'：该路由配置了 hydrateFallback/hydrateFallbackElement，
   *   生成 React Router 的 `lazy` 属性而非 `element` + React.lazy。
   *   不生成同步 import，也不生成 `const X = lazy(...)` 声明。
   * - undefined：受全局 lazy 配置控制
   */
  lazyMode?: 'router'
}

export interface ConfigImport {
  name: string
  source: string
  kind: 'default' | 'named' | 'namespace'
  exported?: string
}

export interface SharedScanContext {
  projectRoot: string
  targetPath: string
  isTs: boolean
  configPattern: string
  /**
   * 页面内联配置的导出名（已解析）
   * @description `null` / `undefined` 表示开关关闭：页面文件不参与配置提取，
   *              生成结果与没有该功能时逐字节一致
   */
  routeConfigName?: string | null
  /** 预计算的 identifier，避免重复调用 extractIdentifier */
  identifier?: string
  componentKeyPrefix: string
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
  // 使用 Map 实现 O(1) 去重：key = `${source}:${kind}:${name}`
  cachedConfigImports: Map<string, ConfigImport>
  // 收集所有配置文件中的顶层函数/变量定义，用于注入到生成的路由文件中
  cachedTopLevelDefs: Set<string>
  // 文件修改时间缓存：用于增量更新判断
  fileModTimes: Map<string, number>
  // 配置文件缓存：key = 配置文件相对项目路径，用于增量恢复
  cachedConfigs: Map<string, PageConfigBase>
  // import 归属索引：key 与 cachedConfigImports 相同，value 为引用它的配置文件相对路径集合；
  // 配置文件删除/重解析时据此清理不再被任何文件引用的 import 条目
  configImportOwners?: Map<string, Set<string>>
  // 增量模式：true 表示只处理变更文件
  incremental?: boolean
  // 变更文件列表：增量模式下需要处理的文件
  changedFiles?: Set<string>
  // 已经告警过的内联配置形状问题（按文件去重，避免 watch / HMR 刷屏）
  warnedRouteConfigFiles?: Set<string>
}

/**
 * 统一的 import 添加函数：处理路径别名、规范化、去重
 * 避免了在多个地方重复实现去重逻辑
 * @param ownerFile 归属的配置文件相对项目路径（可选，用于删除/重解析时的归属追踪）
 */
export function addConfigImport(
  ctx: SharedScanContext,
  imp: Omit<ConfigImport, 'source'> & { source: string },
  configDir: string,
  ownerFile?: string
): void {
  // 跳过 defineConfig - 生成的路由文件本身已经定义了这个函数
  if (imp.name === 'defineConfig') return

  // 处理路径别名 @/ → src/
  let source = imp.source
  const targetDir = path.dirname(ctx.targetPath)
  if (source.startsWith('@/')) {
    const srcDir = path.resolve(ctx.projectRoot, 'src')
    const absPath = path.resolve(srcDir, source.slice(2))
    source = path.relative(targetDir, absPath)
  } else {
    const resolvedSource = path.resolve(configDir, source)
    source = path.relative(targetDir, resolvedSource)
  }

  // 转换为 POSIX 风格并确保以 ./ 或 ../ 开头
  const normalized = normalizePathWithWindows(source)
  const finalSource =
    normalized.startsWith('.') || normalized.startsWith('/')
      ? normalized
      : './' + normalized

  // O(1) 去重
  const key = `${finalSource}:${imp.kind}:${imp.name}`
  if (!ctx.cachedConfigImports.has(key)) {
    ctx.cachedConfigImports.set(key, {
      name: imp.name,
      source: finalSource,
      kind: imp.kind,
      exported: imp.exported
    })
  }

  // 记录 import 归属，供配置文件删除/重解析时清理无主 import
  if (ctx.configImportOwners && ownerFile) {
    let owners = ctx.configImportOwners.get(key)
    if (!owners) {
      owners = new Set()
      ctx.configImportOwners.set(key, owners)
    }
    owners.add(ownerFile)
  }
}

/** 清理集合 / Map 中带指定前缀的 key（配置文件重解析或删除时用） */
function deleteKeysWithPrefix(
  collection: {
    keys(): IterableIterator<string>
    delete(key: string): unknown
  },
  prefix: string
): void {
  const doomed: string[] = []
  for (const key of collection.keys()) {
    if (key.startsWith(prefix)) doomed.push(key)
  }
  for (const key of doomed) collection.delete(key)
}

/** 清理指定配置文件在缓存中的所有旧条目，防止增量更新后陈旧的顶层定义残留 */
function clearConfigFileCache(
  ctx: SharedScanContext,
  relativeProjectPath: string
): void {
  ctx.cachedConfigs.delete(relativeProjectPath)

  // 顶层定义与函数体都以 `${配置文件相对路径}-topLevel-` 为前缀，
  // 原先两段「按前缀收集再删」各写一遍，合并为一处实现
  const prefix = `${relativeProjectPath}-topLevel-`
  deleteKeysWithPrefix(ctx.cachedTopLevelDefs, prefix)
  deleteKeysWithPrefix(ctx.cachedFunctions, prefix)

  // 清理该文件名下的 import 归属；无其他文件引用时一并删除 import 条目，
  // 否则残留的 import 语句会指向可能已不存在的模块
  if (ctx.configImportOwners) {
    const importKeysToRemove: string[] = []
    for (const [key, owners] of ctx.configImportOwners) {
      if (owners.delete(relativeProjectPath) && owners.size === 0) {
        importKeysToRemove.push(key)
      }
    }
    for (const key of importKeysToRemove) {
      ctx.configImportOwners.delete(key)
      ctx.cachedConfigImports.delete(key)
    }
  }
}

/**
 * 组件占位 key：`<前缀>(<相对目标路径>)`
 * @description 这是**跨模块的隐式契约**，不能各写一份：
 *              - `core/template-formatter.ts` 会把 key 整体转义后拼进替换正则，其
 *                `\b` 边界判定专门避开了「key 末尾是 `)`」这一形态（见该文件注释）；
 *              - `core/preview.ts` 用 `route[componentKey]` 反查 `cachedRoutes`；
 *              - `core/routes-builder.ts` 把同一个字符串写进路由对象的组件字段。
 *              三处手写拼装曾各写一份，改格式时要靠全局搜索才敢动，故收敛到这里。
 */
export const makeComponentKey = (
  componentKeyPrefix: string,
  relativeTargetPath: string
): string => `${componentKeyPrefix}(${relativeTargetPath})`

/** 从缓存移除组件文件的路由条目（文件被删除或不再匹配路由条件时调用） */
function removeComponentFromCache(
  ctx: SharedScanContext,
  filePath: string
): void {
  const relativeTargetPath = normalizePathWithWindows(
    getRelativePath(ctx.targetPath, filePath)
  )
  const key = makeComponentKey(ctx.componentKeyPrefix, relativeTargetPath)
  const cached = ctx.cachedRoutes.get(key)
  if (cached) {
    ctx.componentNames.delete(cached.componentName)
    ctx.cachedRoutes.delete(key)
  }
}

/** 从缓存恢复组件文件的路由条目（增量模式下跳过未变更/未修改文件时复用） */
export function restoreComponentFromCache(
  ctx: SharedScanContext,
  filePath: string,
  pagesComponent: Record<string, string>
): void {
  const relativeTargetPath = normalizePathWithWindows(
    getRelativePath(ctx.targetPath, filePath)
  )
  const key = makeComponentKey(ctx.componentKeyPrefix, relativeTargetPath)
  if (ctx.cachedRoutes.has(key)) {
    const relativeProjectPath = getRelativeProjectPath(
      filePath,
      ctx.projectRoot
    )
    const normalizedPath = ctx.normalizeIndexPath(relativeProjectPath, ctx.isTs)
    pagesComponent[`/${normalizedPath}`] = key
  }
}

/** 从缓存恢复配置文件的路由条目（增量模式下跳过未变更/未修改文件时复用） */
export function restoreConfigFromCache(
  ctx: SharedScanContext,
  filePath: string,
  pagesConfig: Record<string, PageConfigBase>
): void {
  const relativeProjectPath = getRelativeProjectPath(filePath, ctx.projectRoot)
  const configKey = `/${relativeProjectPath}`
  const cachedConfig = ctx.cachedConfigs.get(relativeProjectPath)
  if (cachedConfig) {
    pagesConfig[configKey] = cachedConfig
  }
}

/**
 * 从缓存恢复页面内联配置
 * @description key 必须与 `applyInlineConfig` 写入时一致（index 归一路径），
 *              否则增量重建会丢掉未变更页面的配置
 */
export function restoreInlineConfigFromCache(
  ctx: SharedScanContext,
  filePath: string,
  pagesConfig: Record<string, PageConfigBase>
): void {
  const relativeProjectPath = getRelativeProjectPath(filePath, ctx.projectRoot)
  const cachedConfig = ctx.cachedConfigs.get(relativeProjectPath)
  if (cachedConfig) {
    pagesConfig[`/${ctx.normalizeIndexPath(relativeProjectPath, ctx.isTs)}`] =
      cachedConfig
  }
}

function generateTopLevelDefName(
  relativeProjectPath: string,
  originalName: string
): string {
  const extname = path.extname(relativeProjectPath)
  const basename = path.basename(relativeProjectPath, extname)
  const dirname = path.dirname(relativeProjectPath)

  const parts = dirname.split(/[\\/]/).filter(Boolean)
  if (basename !== 'index' && basename !== 'Index') {
    parts.push(basename)
  }

  const prefix = parts
    .filter(part => part !== 'src' && part !== 'pages')
    .map(part => part.replace(/[^a-zA-Z0-9_]/g, ''))
    .join('')

  return `${prefix}${originalName}`
}

/**
 * 把配置里的函数 / CodeFragment 收敛为「占位 key + 缓存源码」，并按需改写顶层定义引用
 * @description 这一步原先分成两趟：先由本文件的 `replaceTopLevelRefsInContent` 改名、
 *              把值重新包成 CodeFragment，再由 `utils/helpers` 的 `formatFunction` 再压缩
 *              一次并换成占位 key。两趟的后果是「函数 / CodeFragment 的遍历」写了两份，
 *              且同一段源码被 minify 两到三次。合并为一趟后，操作序列与原实现逐步对应
 *              （顺序见下），因此产物逐字节不变。
 * @param nameMap 顶层定义改名表；为空表示该配置文件没有顶层定义，跳过改名与随之的二次压缩
 */
export function formatFunction(
  filePath: string,
  content: Record<string, unknown>,
  cachedFunctions: Map<string, string>,
  nameMap: Map<string, string> = new Map()
): Record<string, unknown> {
  const result: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(content)) {
    let source: string | null = null

    if (typeof value === 'function') {
      source = minifyFunctionSource(convertFunctionToArrow(value.toString()))
    } else if (isCodeFragment(value)) {
      source = minifyFunctionSource(value.source)
    }

    if (source === null) {
      result[key] = value
      continue
    }

    if (nameMap.size > 0) {
      source = replaceTopLevelRefs(source, nameMap)
    }

    const functionKey = `${filePath}-${key}`
    result[key] = functionKey
    cachedFunctions.set(functionKey, source)
  }

  return result
}

function replaceTopLevelRefs(
  source: string,
  nameMap: Map<string, string>
): string {
  let result = source
  for (const [oldName, newName] of nameMap) {
    result = replaceVariableReferences(result, oldName, newName)
  }
  return result
}

/**
 * 在字符串字面量之外做整词替换
 * @description 用于重命名顶层定义的**声明**自身（`const a = ...` → `const liba = ...`）。
 *              与 `replaceVariableReferences` 的区别是不做对象简写展开——声明处的
 *              标识符不会出现在对象键位置。不用 `RegExp` 是因为正则无法区分字符串内外，
 *              `const a = '/a/b'` 会被改写成 `const liba = '/liba/b'`。
 */
function replaceIdentifierOutsideStrings(
  source: string,
  oldName: string,
  newName: string
): string {
  let result = ''
  scanWithState(source, (token, _pos, state) => {
    if (!state.inString && token === oldName) {
      result += newName
      return
    }
    result += token
  })
  return result
}

export function replaceVariableReferences(
  source: string,
  oldName: string,
  newName: string
): string {
  let result = ''

  scanWithState(source, (token, pos, state, src) => {
    // 字符串字面量内部原样输出：否则顶层单字符变量名（如 `const a = ...`）
    // 会把字符串文本里的同名内容一并改写。模板字面量的 `${...}` 插值按代码解析，
    // 此时 inString 为 null，插值内的引用仍会正常替换。
    if (state.inString) {
      result += token
      return
    }

    if (isIdentifierChar(token)) {
      const word = token

      if (word === 'get' || word === 'set') {
        result += word
        return
      }

      if (word === oldName) {
        if (
          state.objectDepths.has(state.braceDepth) &&
          state.inObjectKey &&
          !state.afterColon &&
          !state.isComputedKey &&
          !state.inDestructuring
        ) {
          let k = pos + word.length
          while (k < src.length && isWhitespaceChar(src[k])) k++
          if (src[k] !== ':') {
            if (src[k] !== '(') {
              result += word + ': ' + newName
              state.inObjectKey = false
              state.afterColon = true
            } else {
              result += word
            }
          } else {
            result += word
          }
        } else if (state.inDestructuring) {
          result += word
        } else {
          result += newName
        }
      } else {
        result += word
      }
    } else {
      result += token
    }
  })

  return result
}

/** 增量第一道闸：既不在本次变更列表、又有 mtime 记录 ⇒ 直接复用缓存（连 stat 都跳过） */
function canReuseFromCache(ctx: SharedScanContext, filePath: string): boolean {
  return Boolean(
    ctx.incremental &&
    ctx.changedFiles &&
    !ctx.changedFiles.has(filePath) &&
    ctx.fileModTimes.has(filePath)
  )
}

/** 增量第二道闸：拿到 mtime 后复核，文件未比上次处理时更新 ⇒ 复用缓存 */
function canReuseByMtime(
  ctx: SharedScanContext,
  filePath: string,
  mtime: number
): boolean {
  if (!ctx.incremental) return false
  const cachedMtime = ctx.fileModTimes.get(filePath)
  return cachedMtime !== undefined && cachedMtime >= mtime
}

/**
 * 「并行加载 → 串行处理」的文件遍历骨架，带两道增量缓存闸
 * @description 组件阶段与配置阶段原先各写一份同样的三段式（阶段1 缓存命中即恢复 →
 *              阶段2 `Promise.all` 并行 stat/读取 → 阶段3 串行逐个处理并复核 mtime），
 *              差异只在「跳过条件 / 恢复动作 / 加载内容 / 处理逻辑」四处，收敛到这里的
 *              回调参数上；两处共用的是**顺序与闸门语义**，这正是容易改歪的部分。
 *              ⚠️ 串行处理必须严格按输入顺序：组件名唯一化（`_1` 之类后缀）的归属取决于
 *              处理顺序，顺序一变产物就出现无意义差异（见 P5-5）。
 */
async function forEachFileIncremental<T>(
  ctx: SharedScanContext,
  files: readonly string[],
  options: {
    /** 额外跳过条件（组件阶段用它排除配置文件） */
    skip?: (filePath: string) => boolean
    /** 命中第一道闸时的恢复动作 */
    restoreFromCache: (filePath: string) => void
    /** 并行阶段：stat 取 mtime，并按需读取 / 解析 */
    load: (filePath: string) => Promise<{ mtime: number; payload: T }>
    /** 串行阶段：处理未命中缓存的条目 */
    apply: (filePath: string, payload: T) => void
  }
): Promise<void> {
  const pending: string[] = []
  for (const filePath of files) {
    if (options.skip?.(filePath)) continue
    if (canReuseFromCache(ctx, filePath)) {
      options.restoreFromCache(filePath)
      continue
    }
    pending.push(filePath)
  }

  const loaded = await Promise.all(pending.map(options.load))

  for (let i = 0; i < pending.length; i++) {
    const filePath = pending[i]
    const { mtime, payload } = loaded[i]

    if (canReuseByMtime(ctx, filePath, mtime)) {
      options.restoreFromCache(filePath)
      continue
    }

    ctx.fileModTimes.set(filePath, mtime)
    options.apply(filePath, payload)
  }
}

/** 已解析出的配置内容：值 + 需要搬运的 import 与顶层定义 */
interface ResolvedConfigPayload {
  value: Record<string, unknown>
  imports: ConfigImport[]
  topLevelDefs: Array<{ name: string; source: string }>
}

/**
 * 把一份配置登记进生成上下文（独立 `*.config.*` 与页面内联配置共用）
 * @description 顶层定义重命名、import 归属、函数压缩三层处理必须保持一致，
 *              否则两种配置来源会产出不同的生成代码
 */
function registerConfigContent(
  ctx: SharedScanContext,
  filePath: string,
  relativeProjectPath: string,
  configKey: string,
  payload: ResolvedConfigPayload,
  pagesConfig: Record<string, PageConfigBase>
): void {
  const { value: content, imports, topLevelDefs } = payload

  const nameMap = new Map<string, string>()
  if (topLevelDefs.length > 0) {
    for (let i = 0; i < topLevelDefs.length; i++) {
      const def = topLevelDefs[i]
      const newName = generateTopLevelDefName(relativeProjectPath, def.name)
      nameMap.set(def.name, newName)

      // 与引用改写共用字符串感知的替换逻辑：正则替换会把定义自身字符串
      // 字面量里的同名内容一并改掉（`const a = '/a/b'` → `'/admina/b'`）
      const renamedSource = def.name
        ? replaceIdentifierOutsideStrings(def.source, def.name, newName)
        : def.source

      const defKey = `${relativeProjectPath}-topLevel-${i}`
      ctx.cachedTopLevelDefs.add(defKey)
      ctx.cachedFunctions.set(
        defKey,
        ensureTrailingCommaInSingleGeneric(renamedSource)
      )
    }
  }

  if (imports.length > 0) {
    const configDir = path.dirname(filePath)
    for (const imp of imports) {
      addConfigImport(ctx, imp, configDir, relativeProjectPath)
    }
  }

  const configData = formatFunction(
    relativeProjectPath,
    content,
    ctx.cachedFunctions,
    nameMap
  )

  pagesConfig[configKey] = configData
  ctx.cachedConfigs.set(relativeProjectPath, configData)
}

/**
 * 插件自己消费的字段：取值非法会让配置「看起来生效、实际没发生」（`asIndex: 'false'`
 * 被当成真值、`type: 'warp'` 静默降级为 `single`），因此必须在生成期拦下。
 * 透传给路由库的字段（`meta` / `loader` / `props` 等）不做校验。
 */
const CONFIG_FIELD_RULES: ReadonlyArray<{
  field: string
  expected: string
  isValid: (value: unknown) => boolean
}> = [
  {
    field: 'path',
    expected: 'a string',
    isValid: value => typeof value === 'string'
  },
  {
    field: 'name',
    expected: 'a string',
    isValid: value => typeof value === 'string'
  },
  {
    field: 'replacePath',
    expected: 'a string',
    isValid: value => typeof value === 'string'
  },
  {
    field: 'type',
    expected: `'single' or 'wrap'`,
    isValid: value => value === 'single' || value === 'wrap'
  },
  {
    field: 'asIndex',
    expected: 'a boolean',
    isValid: value => typeof value === 'boolean'
  }
]

function describeFieldValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (Array.isArray(value)) return 'an array'
  return 'an object'
}

/**
 * 校验插件消费字段的取值
 * @description 只校验**构建期可静态确定**的值：import 常量 / 函数等以 CodeFragment
 *              形式保存，跳过不报，避免误伤。
 * @returns 每条都是完整错误信息（含文件路径、字段名、实际值与期望值）
 */
function validateConfigFields(
  config: Record<string, unknown>,
  filePath: string
): string[] {
  const problems: string[] = []
  for (const rule of CONFIG_FIELD_RULES) {
    if (!Object.prototype.hasOwnProperty.call(config, rule.field)) continue
    const value = config[rule.field]
    if (isCodeFragment(value)) continue
    if (rule.isValid(value)) continue
    problems.push(
      `"${rule.field}" must be ${rule.expected}: "${filePath}" sets ${rule.field}: ${describeFieldValue(value)}.`
    )
  }
  return problems
}

/** 同一文件只告警一次（watch / HMR 反复扫描时不刷屏） */
function warnOnce(
  ctx: SharedScanContext,
  filePath: string,
  message: string
): void {
  if (!ctx.warnedRouteConfigFiles) ctx.warnedRouteConfigFiles = new Set()
  if (ctx.warnedRouteConfigFiles.has(filePath)) return
  ctx.warnedRouteConfigFiles.add(filePath)
  warn(message)
}

/**
 * 从页面文件提取内联配置并登记
 * @description 形状不符时的处理按「导出名是否用户显式指定」分界：默认名 `routeConfig`
 *              过于常见，按文件告警但不打断构建；自定义名已无歧义，写错就直接报错。
 *              引用本文件顶层定义属于严格 L2 明确禁止的写法，始终报错并给出改法。
 */
function applyInlineConfig(
  ctx: SharedScanContext,
  filePath: string,
  relativeProjectPath: string,
  source: string,
  pagesConfig: Record<string, PageConfigBase>
): void {
  const exportName = ctx.routeConfigName!
  // 文件内容可能已改（routeConfig 被删掉）：先清掉该文件上一轮的配置残留
  clearConfigFileCache(ctx, relativeProjectPath)

  const result = extractInlineRouteConfig(
    source,
    exportName,
    filePath.endsWith('.vue')
  )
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
        `or move the whole configuration to a "*.config.*" file (which supports local definitions).`
    )
  }

  // 字段取值非法会让插件静默走错分支，内联配置直接报错
  const problems = validateConfigFields(result.value, filePath)
  if (problems.length > 0) throw new Error(problems.join('\n'))

  // 内联配置挂在页面组件自身的 key 上（与 pagesComponent 同一套 index 归一规则），
  // 路由组装时先查这个 key，再回落到独立 `*.config.*`
  const inlineKey = `/${ctx.normalizeIndexPath(relativeProjectPath, ctx.isTs)}`
  registerConfigContent(
    ctx,
    filePath,
    relativeProjectPath,
    inlineKey,
    { value: result.value, imports: result.imports, topLevelDefs: [] },
    pagesConfig
  )
}

/**
 * 单次目录遍历，同时收集组件和配置文件。
 */
export async function scanAllFiles(
  componentPattern: string,
  configPattern: string,
  pageDir: string,
  filterComponentFiles: ((files: string[]) => string[]) | undefined,
  shouldCheckDefaultExport: boolean,
  ctx: SharedScanContext
): Promise<{
  pagesComponent: Record<string, string>
  pagesConfig: Record<string, PageConfigBase>
}> {
  const componentExts = parsePattern(componentPattern).extensions
  const configExts = parsePattern(configPattern).extensions

  // 单次遍历同时收集
  // 注意：configFiles 必须在 componentFiles 之前检查，因为 .config.tsx 的扩展名
  // 与组件扩展名 .tsx 重叠，globMulti 仅将文件归入首个匹配的组
  const { configFiles, componentFiles } = await globMulti(pageDir, {
    configFiles: configExts,
    componentFiles: componentExts
  })

  // 对组件文件应用用户自定义过滤或 hasDefaultExport 预检
  let filteredComponentFiles = componentFiles
  if (filterComponentFiles) {
    filteredComponentFiles = filterComponentFiles(filteredComponentFiles)
  } else if (shouldCheckDefaultExport) {
    const checks = await Promise.all(
      filteredComponentFiles.map(hasDefaultExport)
    )
    filteredComponentFiles = filteredComponentFiles.filter((_, i) => checks[i])
  }

  // 处理组件文件
  const pagesComponent: Record<string, string> = {}
  // 内联配置与独立配置文件写入同一张表：内联用页面文件自身路径作 key，
  // 纯 `*.config.*` 模式下这张表不会出现页面路径，行为与之前一致
  const pagesConfig: Record<string, PageConfigBase> = {}
  const identifier = ctx.identifier ?? extractIdentifier(configPattern)

  await forEachFileIncremental<string | undefined>(
    ctx,
    filteredComponentFiles,
    {
      // 配置文件不参与组件收集（.config.tsx 与组件扩展名重叠，交给 configFiles 组）
      skip: filePath => filePath.includes(identifier),
      restoreFromCache: filePath => {
        restoreComponentFromCache(ctx, filePath, pagesComponent)
        // 未变更的页面上一次已提取过内联配置：直接复用，避免多读一次文件
        if (ctx.routeConfigName) {
          restoreInlineConfigFromCache(ctx, filePath, pagesConfig)
        }
      },
      load: async filePath => {
        const mtime = (await fs.promises.stat(filePath)).mtime.getTime()
        return {
          mtime,
          // 开关关闭时不读内容：与没有内联配置功能时保持一致的 I/O 行为
          payload: ctx.routeConfigName
            ? await readFileWithCache(filePath)
            : undefined
        }
      },
      apply: (filePath, source) => {
        const relativeProjectPath = getRelativeProjectPath(
          filePath,
          ctx.projectRoot
        )
        const normalizedPath = ctx.normalizeIndexPath(
          relativeProjectPath,
          ctx.isTs
        )
        const relativeTargetPath = normalizePathWithWindows(
          getRelativePath(ctx.targetPath, filePath)
        )

        const baseComponentName = generateComponentName(relativeTargetPath)
        const componentName = generateUniqueComponentName(
          baseComponentName,
          ctx.componentNames
        )
        const key = makeComponentKey(ctx.componentKeyPrefix, relativeTargetPath)

        pagesComponent[`/${normalizedPath}`] = key
        ctx.cachedRoutes.set(key, {
          path: relativeTargetPath,
          componentName
        })

        if (ctx.routeConfigName && source) {
          applyInlineConfig(
            ctx,
            filePath,
            relativeProjectPath,
            source,
            pagesConfig
          )
        }
      }
    }
  )

  if (ctx.incremental && ctx.changedFiles) {
    const componentFileSet = new Set(filteredComponentFiles)
    const configFileSet = new Set(configFiles)
    for (const filePath of ctx.changedFiles) {
      if (!componentFileSet.has(filePath) && !configFileSet.has(filePath)) {
        ctx.fileModTimes.delete(filePath)
        const relativeProjectPath = getRelativeProjectPath(
          filePath,
          ctx.projectRoot
        )
        clearConfigFileCache(ctx, relativeProjectPath)
        // cachedRoutes 残留会让 importList 生成指向已删除文件的 import，
        // 导致虚拟模块 import-analysis 报 "Does the file exist?" 500 错误
        removeComponentFromCache(ctx, filePath)
      }
    }
  }

  // 处理配置文件
  await forEachFileIncremental<
    Awaited<ReturnType<typeof getDefaultExportContent>>
  >(ctx, configFiles, {
    restoreFromCache: filePath =>
      restoreConfigFromCache(ctx, filePath, pagesConfig),
    load: async filePath => ({
      mtime: (await fs.promises.stat(filePath)).mtime.getTime(),
      payload: await getDefaultExportContent(filePath)
    }),
    apply: (filePath, parsed) => {
      const relativeProjectPath = getRelativeProjectPath(
        filePath,
        ctx.projectRoot
      )
      clearConfigFileCache(ctx, relativeProjectPath)
      if (!parsed) {
        warn(
          `${filePath} does not conform to configuration file requirements, skipping.`
        )
        return
      }

      const { value: content, imports, topLevelDefs, hasNamedExport } = parsed

      if (hasNamedExport) {
        warn(
          `${filePath} contains named exports, which is not allowed in config files. Skipping this config file.`
        )
        return
      }

      if (!content) {
        warn(
          `${filePath}: default export is not a valid configuration object, skipping.\n` +
            `  ${ROUTE_CONFIG_SHAPE_HINT}`
        )
        return
      }

      // `*.config.*` 现无字段校验；直接 error 会让存量项目构建失败，故先 warn
      for (const problem of validateConfigFields(content, filePath)) {
        warn(problem)
      }

      registerConfigContent(
        ctx,
        filePath,
        relativeProjectPath,
        `/${relativeProjectPath}`,
        { value: content, imports, topLevelDefs },
        pagesConfig
      )
    }
  })

  return { pagesComponent, pagesConfig }
}
