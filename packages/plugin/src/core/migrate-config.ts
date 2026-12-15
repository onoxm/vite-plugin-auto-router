/**
 * `*.config.*` → 页面内联 `routeConfig` 的自动迁移
 * @description 插件选项 `migrateConfig` 开启后，在扫描之前把独立配置文件的内容
 *              搬到配对页面的 `routeConfig` 导出里，并删除旧配置文件。
 *              产物与手写内联配置完全等价，因此生成结果与迁移前逐字节一致。
 *
 *              「无损」是硬约束：只接受
 *              - 默认导出为对象字面量 / `defineConfig({...})` / 返回对象的函数
 *              - 文件里除 import 与默认导出外没有其他顶层语句
 *              - 没有引用本文件顶层定义（严格 L2）
 *              - import 绑定与页面现有声明不冲突
 *              任一条件不满足就跳过并告警，保留原配置文件让用户手动处理。
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  extractConfigExtsFromPattern,
  getRelativeProjectPath,
  globMulti,
  info,
  invalidateFileCache,
  normalizePathWithWindows,
  parsePattern,
  warn
} from '../utils'
import {
  isWhitespaceChar,
  skipBlockComment,
  skipLineComment
} from '../utils/string-scanner'
import { parseConfigValueAt } from '../parser/config-parser'
import type { ImportInfo, TopLevelScan } from '../parser/top-level-scanner'
import { scanTopLevel, skipStatementEnd } from '../parser/top-level-scanner'
import {
  findMatchingBracket,
  readIdentifier,
  skipSpaces
} from '../parser/tokenizer'
import { findVueScriptBlocks, type VueScriptBlock } from '../parser/vue-sfc'
import { extractInlineRouteConfig } from './inline-config'
import { findPairedComponentPath } from './route-paths'
import type { SharedScanContext } from './scanner-context'

/** `migrateConfig` 的对象形态 */
export interface MigrateConfigSettings {
  /**
   * 迁移要扫描的配置文件 glob（相对 pagesDir）
   * @description 不传时沿用插件的 `configPattern`。1.0 移除 `*.config.*`
   *              扫描后，这个字段让迁移功能可以独立工作
   */
  configPattern?: string
  /** 只输出计划，不写盘、不删除文件 */
  dryRun?: boolean
}

/** `migrateConfig` 接受的写法 */
export type MigrateConfigSetting = boolean | 'dry-run' | MigrateConfigSettings

/** 归一化后的迁移设置（内部使用） */
export interface ResolvedMigrateConfig {
  configPattern: string
  dryRun: boolean
}

/**
 * 把公开写法归一化为内部设置
 * @description `true` / `'dry-run'` 沿用主 `configPattern`；对象形态可以单独
 *              指定迁移扫描的 glob，从而在移除 `*.config.*` 扫描后继续工作
 */
export function normalizeMigrateConfig(
  option: MigrateConfigSetting | undefined,
  defaultPattern: string
): ResolvedMigrateConfig | null {
  if (!option) return null
  if (option === true) {
    return { configPattern: defaultPattern, dryRun: false }
  }
  if (option === 'dry-run') {
    return { configPattern: defaultPattern, dryRun: true }
  }

  const configPattern = option.configPattern ?? defaultPattern
  if (typeof configPattern !== 'string' || !configPattern.trim()) {
    throw new Error('migrateConfig.configPattern must be a non-empty string.')
  }
  return { configPattern, dryRun: Boolean(option.dryRun) }
}

export interface MigrateConfigOptions {
  ctx: SharedScanContext
  /** 页面目录（绝对路径）；迁移使用自己的 configPattern 时据此重新扫描 */
  pagesDir: string
  /** 本轮扫描到的配置文件（绝对路径，已归一化） */
  configFiles: string[]
  /** 本轮会参与路由生成的页面组件（绝对路径，已归一化） */
  componentFiles: string[]
  /** 组件扩展名（含前导点，如 `.tsx` / `.vue`） */
  componentExts: string[]
}

export interface MigrateConfigResult {
  /** 未被迁移、仍需要按独立配置文件扫描的文件 */
  remainingConfigFiles: string[]
  /** 已删除的配置文件（调用方据此清理增量缓存） */
  removedConfigFiles: string[]
  /** 被改写的页面（调用方据此让增量扫描重新读取） */
  migratedPages: string[]
}

/** 页面顶层可用的绑定集合（含 import 与顶层声明） */
interface PageBindings {
  imports: Map<string, ImportInfo>
  declared: Set<string>
}

const BOM = '\uFEFF'

const stripBom = (source: string): string =>
  source.startsWith(BOM) ? source.slice(1) : source

/** 解析一条 import 语句，得到绑定与（对副作用 import 而言）模块来源 */
function parseImportStatement(text: string): {
  bindings: Array<[string, ImportInfo]>
  source: string | null
} {
  const scan = scanTopLevel(text)
  const bindings = Array.from(scan.imports.entries())
  if (bindings.length > 0) {
    return { bindings, source: bindings[0][1].source }
  }
  const match = text.match(/^(?:import\s*)?(?:from\s*)?['"]([^'"]+)['"]/)
  return { bindings, source: match ? match[1] : null }
}

function collectBindings(source: string): PageBindings {
  const body = stripBom(source)
  const scan = scanTopLevel(body)
  const declared = new Set<string>()
  for (const name of scan.topLevelVars.keys()) declared.add(name)
  for (const def of scan.topLevelDefs) declared.add(def.name)
  for (const name of scan.exportedNames) declared.add(name)

  return {
    imports: scan.imports,
    declared
  }
}

const sameImport = (a: ImportInfo, b: ImportInfo): boolean =>
  a.source === b.source &&
  a.kind === b.kind &&
  (a.exported ?? undefined) === (b.exported ?? undefined) &&
  Boolean(a.typeOnly) === Boolean(b.typeOnly)

/**
 * 判断配置文件是否只由 import 与默认导出组成
 * @description 顶部语句里的副作用（如 `console.log(...)`）无法随配置一起搬走，
 *              静默删除会改变项目行为，因此这类文件一律跳过
 */
function hasExtraTopLevelCode(
  source: string,
  scan: TopLevelScan,
  exportStart: number,
  exportEnd: number
): boolean {
  const importRanges: Array<[number, number]> = scan.importStatements.map(
    range => [range.start, range.end]
  )
  const ranges = [...importRanges, [exportStart, exportEnd]].sort(
    (a, b) => a[0] - b[0]
  )

  const parts: string[] = []
  let cursor = 0
  for (const [start, end] of ranges) {
    if (start > cursor) parts.push(source.slice(cursor, start))
    cursor = Math.max(cursor, end)
  }
  parts.push(source.slice(cursor))

  const rest = parts.join('\n')
  let i = 0
  while (i < rest.length) {
    const ch = rest[i]
    if (isWhitespaceChar(ch) || ch === ';') {
      i++
      continue
    }
    if (ch === '/' && rest[i + 1] === '/') {
      i = skipLineComment(rest, i)
      continue
    }
    if (ch === '/' && rest[i + 1] === '*') {
      i = skipBlockComment(rest, i)
      continue
    }
    return true
  }
  return false
}

/** 在脚本块 / 模块顶部插入 import 语句；没有 import 时插到最前面 */
function insertImports(source: string, importTexts: string[]): string {
  if (importTexts.length === 0) return source

  const bom = source.startsWith(BOM) ? BOM : ''
  const body = stripBom(source)
  const scan = scanTopLevel(body)
  const last = scan.importStatements[scan.importStatements.length - 1]
  const block = importTexts.join('\n')

  if (last) {
    return bom + body.slice(0, last.end) + '\n' + block + body.slice(last.end)
  }

  const leading = body.startsWith('\n') ? '\n' : ''
  return bom + leading + block + '\n' + body.slice(leading.length)
}

/** 在文件 / 脚本块末尾追加导出声明 */
function appendExport(source: string, exportText: string): string {
  return `${source.replace(/\s*$/, '')}\n\n${exportText}\n`
}

/** 找出配置文件的配对页面（与 `getCompPathFromConfig` 同一套命名规则） */
function findPairedPage(
  configFile: string,
  componentFiles: Set<string>,
  projectRoot: string,
  configExts: string[],
  componentExts: string[]
): string | null {
  const relative = getRelativeProjectPath(configFile, projectRoot)
  const paired = findPairedComponentPath(
    relative,
    configExts,
    componentExts,
    candidate =>
      componentFiles.has(
        normalizePathWithWindows(path.resolve(projectRoot, candidate))
      )
  )
  return paired
    ? normalizePathWithWindows(path.resolve(projectRoot, paired))
    : null
}

/** 同一配置文件只告警一次（watch / HMR 反复扫描时不刷屏） */
function warnSkip(
  ctx: SharedScanContext,
  configFile: string,
  reason: string
): void {
  if (!ctx.warnedMigrationFiles) ctx.warnedMigrationFiles = new Set()
  if (ctx.warnedMigrationFiles.has(configFile)) return
  ctx.warnedMigrationFiles.add(configFile)
  warn(
    `Skipped migrating "${configFile}" to an inline routeConfig: ${reason}. ` +
      `The config file was left untouched; migrate it manually or remove it.`
  )
}

interface ImportPlan {
  /** 需要复制到页面里的 import 语句原文 */
  texts: string[]
  /** 与页面现有绑定冲突的说明；非空表示不能迁移 */
  conflict: string | null
}

/**
 * 计算需要复制的 import 并检测冲突
 * @param page 目标作用域内的现有绑定（React = 整文件；Vue = 目标 script 块）
 */
function planImports(importTexts: string[], page: PageBindings): ImportPlan {
  const knownImports = new Map(page.imports)
  const knownNames = new Set<string>()
  for (const name of page.declared) knownNames.add(name)
  for (const name of knownImports.keys()) knownNames.add(name)
  const knownSources = new Set(
    Array.from(knownImports.values(), info => info.source)
  )

  const texts: string[] = []

  for (const text of importTexts) {
    const { bindings, source } = parseImportStatement(text)

    if (bindings.length === 0) {
      // 副作用 import：页面已经引入了同一个模块就不再重复
      if (source && knownSources.has(source)) continue
      if (source) knownSources.add(source)
      texts.push(text)
      continue
    }

    const matched = bindings.filter(([name, info]) => {
      const existing = knownImports.get(name)
      return existing ? sameImport(existing, info) : false
    })
    if (matched.length === bindings.length) continue

    if (matched.length > 0) {
      return {
        texts: [],
        conflict: `the import "${matched[0][0]}" from "${matched[0][1].source}" is partially imported by the page`
      }
    }

    const clash = bindings.find(([name]) => knownNames.has(name))
    if (clash) {
      return {
        texts: [],
        conflict: `the import name "${clash[0]}" is already used by the page`
      }
    }

    for (const [name, info] of bindings) {
      knownImports.set(name, info)
      knownNames.add(name)
      if (source) knownSources.add(source)
    }
    texts.push(text)
  }

  return { texts, conflict: null }
}

interface ConfigAnalysis {
  /** 写进页面的初始化源码（`defineConfig(...)` 包裹时已解包为对象） */
  initializer: string
  importTexts: string[]
  /** 配置用虚拟模块的 `defineConfig` 包裹时，页面需要的类型来源 */
  routeTypeSource?: string
}

const TOP_LEVEL_DEFS_REASON =
  'the config file declares top-level definitions (const/let/var/function/class/type) that the config references'
const SHAPE_REASON =
  'the route config is not an object literal, defineConfig({...}) or a function returning an object'
const EXTRA_CODE_REASON =
  'the config file contains statements other than imports and the route config export'

/**
 * 重新渲染删掉某个绑定后的 import 语句
 * @returns `ok: false` 表示结构太复杂（如 type / value 混用），保持原样；
 *          `ok: true` 且 `text: null` 表示整条语句可以删除
 */
function rewriteImportWithout(
  source: string | null,
  bindings: Array<[string, ImportInfo]>
): { ok: false } | { ok: true; text: string | null } {
  if (!source) return { ok: false }
  if (bindings.length === 0) return { ok: true, text: null }

  const typeOnly = bindings.filter(([, info]) => info.typeOnly)
  if (typeOnly.length > 0 && typeOnly.length !== bindings.length) {
    return { ok: false }
  }

  const defaults = bindings.filter(([, info]) => info.kind === 'default')
  const namespaces = bindings.filter(([, info]) => info.kind === 'namespace')
  const named = bindings.filter(([, info]) => info.kind === 'named')
  if (defaults.length > 1 || namespaces.length > 1) return { ok: false }

  const parts: string[] = []
  if (defaults[0]) parts.push(defaults[0][0])
  if (namespaces[0]) parts.push(`* as ${namespaces[0][0]}`)
  if (named.length > 0) {
    const specifiers = named.map(([local, info]) => {
      const exported = info.exported ?? local
      return exported === local ? local : `${exported} as ${local}`
    })
    parts.push(`{ ${specifiers.join(', ')} }`)
  }

  const keyword = typeOnly.length > 0 ? 'import type' : 'import'
  return { ok: true, text: `${keyword} ${parts.join(', ')} from '${source}'` }
}

/**
 * 把 `defineConfig({...})` 解包成对象，并从 import 中移除 `defineConfig`
 * @description `defineConfig` 只是类型辅助函数，解包不改变运行时语义。
 *              来自 `virtual:onoxm-auto-router/{react|vue}` 时额外准备
 *              页面侧的 `RouteConfig` 类型导入；其他来源只解包、不加类型。
 */
function unwrapDefineConfigCall(
  initializer: string,
  scan: TopLevelScan,
  importTexts: string[]
): ConfigAnalysis | null {
  const ident = readIdentifier(initializer, 0)
  if (!ident) return null

  const importInfo = scan.imports.get(ident.name)
  if (
    !importInfo ||
    importInfo.kind !== 'named' ||
    importInfo.exported !== 'defineConfig'
  ) {
    return null
  }

  const open = skipSpaces(initializer, ident.end)
  if (initializer[open] !== '(') return null
  const argStart = skipSpaces(initializer, open + 1)
  if (initializer[argStart] !== '{') return null
  const objEnd = findMatchingBracket(initializer, argStart, '{', '}')
  if (objEnd < 0) return null
  const close = skipSpaces(initializer, objEnd + 1)
  if (initializer[close] !== ')') return null
  if (initializer.slice(skipSpaces(initializer, close + 1)).trim()) return null

  const statementIndex = importTexts.findIndex(text =>
    parseImportStatement(text).bindings.some(([name]) => name === ident.name)
  )
  if (statementIndex < 0) return null

  const parsed = parseImportStatement(importTexts[statementIndex])
  const remaining = parsed.bindings.filter(([name]) => name !== ident.name)
  const rewritten = rewriteImportWithout(parsed.source, remaining)
  if (!rewritten.ok) return null

  const nextImports = importTexts.slice()
  if (rewritten.text === null) nextImports.splice(statementIndex, 1)
  else nextImports[statementIndex] = rewritten.text

  return {
    initializer: initializer.slice(argStart, objEnd + 1),
    importTexts: nextImports,
    ...(importInfo.source.startsWith('virtual:onoxm-auto-router/')
      ? { routeTypeSource: importInfo.source }
      : {})
  }
}

/** 解析并校验配置文件；失败时返回跳过原因 */
function analyzeConfig(
  configSource: string,
  routeConfigName: string
): { analysis: ConfigAnalysis } | { reason: string } {
  const scan = scanTopLevel(configSource)
  let initPos = -1
  let exportStart = -1

  if (scan.exportDefaultPos >= 0) {
    initPos = scan.exportDefaultPos
    exportStart = configSource.lastIndexOf('export', initPos)
    if (
      exportStart < 0 ||
      !/^export\s+default\b/.test(configSource.slice(exportStart, initPos))
    ) {
      return {
        reason: 'the default export is not written as `export default ...`'
      }
    }
    if (scan.hasNamedExport) {
      return { reason: 'the config file contains named exports' }
    }
    if (scan.topLevelDefs.length > 0) {
      return { reason: TOP_LEVEL_DEFS_REASON }
    }
  } else {
    // 具名写法：`export const routeConfig = ...`
    const direct = scan.directExports.get(routeConfigName)
    if (!direct || !scan.exportedNames.has(routeConfigName)) {
      return {
        reason: `the config file has neither a default export nor an exported "${routeConfigName}"`
      }
    }
    if (Array.from(scan.exportedNames).some(name => name !== routeConfigName)) {
      return {
        reason:
          'the config file contains named exports other than the route config'
      }
    }
    if (scan.topLevelDefs.some(def => def.name !== routeConfigName)) {
      return { reason: TOP_LEVEL_DEFS_REASON }
    }
    initPos = scan.topLevelVars.get(routeConfigName) ?? -1
    if (initPos < 0) {
      return { reason: 'the route config export is not a variable declaration' }
    }
    exportStart = direct.start
  }

  const value = parseConfigValueAt(configSource, initPos, scan)
  if (!value) return { reason: SHAPE_REASON }

  const initEnd = skipStatementEnd(configSource, initPos)
  const exportEnd = initEnd < 0 ? configSource.length : initEnd

  if (hasExtraTopLevelCode(configSource, scan, exportStart, exportEnd)) {
    return { reason: EXTRA_CODE_REASON }
  }

  let initializer = configSource
    .slice(initPos, exportEnd)
    .trim()
    .replace(/;\s*$/, '')
  if (!initializer) {
    return { reason: 'the route config export is empty' }
  }

  let importTexts = scan.importStatements.map(range =>
    configSource.slice(range.start, range.end).trim()
  )

  const unwrapped = unwrapDefineConfigCall(initializer, scan, importTexts)
  if (unwrapped) {
    initializer = unwrapped.initializer
    importTexts = unwrapped.importTexts
    return {
      analysis: {
        initializer,
        importTexts,
        routeTypeSource: unwrapped.routeTypeSource
      }
    }
  }

  return { analysis: { initializer, importTexts } }
}

const isSetupBlock = (source: string, block: VueScriptBlock): boolean => {
  const tagStart = source.lastIndexOf('<script', block.start)
  const tag = source.slice(tagStart, block.start)
  return /\bsetup\b/.test(tag)
}

const readBlockLang = (
  source: string,
  block: VueScriptBlock
): string | null => {
  const tagStart = source.lastIndexOf('<script', block.start)
  const tag = source.slice(tagStart, block.start)
  const match = tag.match(/\blang\s*=\s*["']([^"']+)["']/)
  return match ? match[1] : null
}

const isTsLang = (lang: string | null): boolean =>
  lang === 'ts' || lang === 'tsx'

/** 在 Vue SFC 里写入 import 与导出 */
function writeVuePage(
  source: string,
  importTexts: string[],
  exportText: string,
  routeConfigName: string,
  isTs: boolean,
  requiresTs: boolean
): { source: string } | { reason: string } {
  const blocks = findVueScriptBlocks(source)
  const target = blocks.find(block => !isSetupBlock(source, block))

  if (target) {
    if (requiresTs && !isTsLang(readBlockLang(source, target))) {
      return {
        reason:
          'the config requires TypeScript but the target <script> block is JavaScript'
      }
    }

    const bindings = collectBindings(target.content)
    if (bindings.imports.has(routeConfigName)) {
      return { reason: `the page already binds "${routeConfigName}"` }
    }
    if (bindings.declared.has(routeConfigName)) {
      return { reason: `the page already declares "${routeConfigName}"` }
    }

    const plan = planImports(importTexts, bindings)
    if (plan.conflict) return { reason: plan.conflict }

    let content = insertImports(target.content, plan.texts)
    content = appendExport(content, exportText)
    return {
      source: source.slice(0, target.start) + content + source.slice(target.end)
    }
  }

  // 只有 `<script setup>`（或没有 script）：新建普通 `<script>` 块。
  // setup 作用域里的声明无法在普通块里引用，因此不能把 import 留在 setup 里复用；
  // 同名绑定又会导致重复声明，只能跳过让用户手动合并。
  for (const block of blocks) {
    const bindings = collectBindings(block.content)
    if (bindings.declared.has(routeConfigName)) {
      return { reason: `the page already declares "${routeConfigName}"` }
    }
    for (const text of importTexts) {
      const { bindings: entries } = parseImportStatement(text)
      const clash = entries.find(([name]) => bindings.imports.has(name))
      if (clash) {
        return {
          reason:
            `the import name "${clash[0]}" is already imported by the <script setup> block; ` +
            `move it into a plain <script> block first`
        }
      }
    }
  }

  const lang =
    (blocks.length > 0 ? readBlockLang(source, blocks[0]) : null) ??
    (isTs ? 'ts' : null)
  if (requiresTs && !isTsLang(lang)) {
    return {
      reason:
        'the config requires TypeScript but the new <script> block would be JavaScript'
    }
  }
  const langAttr = lang ? ` lang="${lang}"` : ''
  const inner = [...importTexts, exportText].join('\n\n')
  const blockText = `<script${langAttr}>\n${inner}\n</script>`

  const firstTag = blocks.length
    ? source.lastIndexOf('<script', blocks[0].start)
    : -1
  const templateAt = source.indexOf('<template')
  const bomLen = source.startsWith(BOM) ? BOM.length : 0
  const insertAt =
    firstTag >= 0 ? firstTag : templateAt >= 0 ? templateAt : bomLen

  return {
    source:
      source.slice(0, insertAt) + blockText + '\n\n' + source.slice(insertAt)
  }
}

/** 尝试迁移单个配置文件；返回 null 表示可迁移（dry-run 时不落盘），否则为跳过原因 */
async function tryMigrate(
  ctx: SharedScanContext,
  configFile: string,
  pageFile: string,
  routeConfigName: string,
  dryRun: boolean
): Promise<string | null> {
  const configSource = await fs.promises.readFile(configFile, 'utf-8')
  const pageSource = await fs.promises.readFile(pageFile, 'utf-8')
  const isVue = pageFile.endsWith('.vue')
  const configIsTs = /\.(?:ts|tsx|mts|cts)$/.test(configFile)

  if (
    extractInlineRouteConfig(pageSource, routeConfigName, isVue).status !==
    'absent'
  ) {
    return `the page already exports "${routeConfigName}"`
  }

  const analyzed = analyzeConfig(configSource, routeConfigName)
  if ('reason' in analyzed) return analyzed.reason

  const { initializer, importTexts, routeTypeSource } = analyzed.analysis
  // TS 配置语法或 `RouteConfig` 类型标注都需要目标文件是 TypeScript
  const needsTs = configIsTs || Boolean(routeTypeSource)

  // 把 TS 语法搬进 JS 文件会直接产生语法错误，宁可不迁移
  if (!isVue && needsTs && /\.jsx?$/.test(pageFile)) {
    return 'the config requires TypeScript but the page is a JavaScript file'
  }

  const typeImport = routeTypeSource
    ? `import type { RouteConfig } from '${routeTypeSource}'`
    : null
  const pageImports = typeImport ? [...importTexts, typeImport] : importTexts
  const exportText = routeTypeSource
    ? `export const ${routeConfigName}: RouteConfig = ${initializer}`
    : `export const ${routeConfigName} = ${initializer}`

  let nextSource: string
  if (isVue) {
    const written = writeVuePage(
      pageSource,
      pageImports,
      exportText,
      routeConfigName,
      ctx.isTs,
      needsTs
    )
    if ('reason' in written) return written.reason
    nextSource = written.source
  } else {
    const bindings = collectBindings(pageSource)
    if (bindings.imports.has(routeConfigName)) {
      return `the page already binds "${routeConfigName}"`
    }
    if (bindings.declared.has(routeConfigName)) {
      return `the page already declares "${routeConfigName}"`
    }

    const plan = planImports(pageImports, bindings)
    if (plan.conflict) return plan.conflict
    nextSource = appendExport(insertImports(pageSource, plan.texts), exportText)
  }

  if (dryRun) return null

  await fs.promises.writeFile(pageFile, nextSource, 'utf-8')
  await fs.promises.unlink(configFile)
  invalidateFileCache(pageFile)
  invalidateFileCache(configFile)
  ctx.fileModTimes.delete(pageFile)
  ctx.fileModTimes.delete(configFile)
  ctx.changedFiles?.add(pageFile)

  return null
}

/**
 * 迁移本轮扫描到的全部配置文件
 * @description 在组件扫描之前调用：迁移后页面会被标记为变更，避免增量缓存
 *              复用迁移前的旧内容
 */
export async function migrateConfigFiles({
  ctx,
  pagesDir,
  configFiles,
  componentFiles,
  componentExts
}: MigrateConfigOptions): Promise<MigrateConfigResult> {
  const routeConfigName = ctx.routeConfigName
  const settings = ctx.migrateConfig
  if (!settings || !routeConfigName) {
    return {
      remainingConfigFiles: configFiles,
      removedConfigFiles: [],
      migratedPages: []
    }
  }

  // 迁移的 glob 与主扫描一致时复用本轮结果；不一致时自行扫描，
  // 这样 1.0 移除 `*.config.*` 扫描后迁移仍可独立工作
  const files =
    settings.configPattern === ctx.configPattern
      ? configFiles
      : (
          await globMulti(pagesDir, {
            configFiles: parsePattern(settings.configPattern).extensions
          })
        ).configFiles

  const dryRun = settings.dryRun
  const componentSet = new Set(componentFiles)
  const configExts = extractConfigExtsFromPattern(settings.configPattern)
  const leftUntouched: string[] = []
  const removedConfigFiles: string[] = []
  const migratedPages: string[] = []
  const migrated: Array<{ configFile: string; pageFile: string }> = []

  for (const configFile of files) {
    const pageFile = findPairedPage(
      configFile,
      componentSet,
      ctx.projectRoot,
      configExts,
      componentExts
    )
    if (!pageFile) {
      leftUntouched.push(configFile)
      continue
    }

    const reason = await tryMigrate(
      ctx,
      configFile,
      pageFile,
      routeConfigName,
      dryRun
    )
    if (reason) {
      warnSkip(ctx, configFile, reason)
      leftUntouched.push(configFile)
      continue
    }

    migrated.push({ configFile, pageFile })
    if (dryRun) {
      // 预览模式：不删除、不写页面，配置文件仍然按原方式参与生成
      leftUntouched.push(configFile)
    } else {
      removedConfigFiles.push(configFile)
      migratedPages.push(pageFile)
    }
  }

  // 迁移完成后一次性列出改动，既能看到「迁了哪些」，也不会在 watch 模式里
  // 每轮都重复打印没有实际迁移的进度
  if (migrated.length > 0) {
    const prefix = dryRun ? '[dry-run] ' : ''
    info(
      `${prefix}Migrated ${migrated.length} config file(s) to inline "${routeConfigName}":`
    )
    migrated.forEach(({ configFile, pageFile }, index) => {
      info(
        `  [${index + 1}/${migrated.length}] ${getRelativeProjectPath(configFile, ctx.projectRoot)} -> ${getRelativeProjectPath(pageFile, ctx.projectRoot)}`
      )
    })
    if (leftUntouched.length > 0) {
      info(`  ${leftUntouched.length} config file(s) left untouched.`)
    }
    if (dryRun) {
      info('  (dry run: no files were written or deleted)')
    }
  }

  const removedSet = new Set(removedConfigFiles)
  return {
    remainingConfigFiles: configFiles.filter(file => !removedSet.has(file)),
    removedConfigFiles,
    migratedPages
  }
}
