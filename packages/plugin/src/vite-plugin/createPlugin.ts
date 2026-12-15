/**
 * Vite 插件创建函数
 * @description 提供创建插件的核心逻辑：插件生命周期接入与生成参数构造。
 *              路由代码始终通过虚拟模块提供（不写盘），
 *              HMR 调度逻辑（文件过滤、防抖重建、重入保护）在 ./hmr-controller.ts 中，
 *              文件事件通过 hotUpdate 钩子接入（覆盖新增/修改/删除三类事件）。
 */
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import {
  normalizePath,
  type HotUpdateOptions,
  type Plugin,
  type ResolvedConfig,
  type ViteDevServer
} from 'vite'
import {
  generateRoutesTemplate,
  type GenerateRoutesTemplateParams
} from '../core/generate-routes-file'
import type { RouteMeta } from '../core/route-manifest'
import {
  extractInlineRouteConfig,
  resolveRouteConfigExportName
} from '../core/inline-config'
import { frameworkAdapters } from '../core/framework-adapters'
import { findVueScriptBlocks } from '../parser/vue-sfc'
import type { BuiltinLogPreset } from '../log'
import {
  DEFAULT_CONFIG_PATTERN,
  DEFAULT_INJECT_TYPES,
  DEFAULT_KEEP_HOME,
  DEFAULT_KEEP_ROOT,
  DEFAULT_LAZY,
  DEFAULT_PAGES_DIR,
  formatPagesDir,
  invalidateFileCache,
  logError,
  setLoggerOptions,
  warn,
  type LogMode
} from '../utils'
import { formatRoutesFile, useTs } from '../core/helpers'
import {
  ensureVirtualModuleTypes,
  resolveTypesDir
} from './ensure-virtual-types'
import { createHmrController } from './hmr-controller'
import { createPresetRunner, type PresetRunner } from './preset-runner'
import type { Preset } from './preset'
import type { MigrateConfigSetting } from '../core/migrate-config'
import type { OnoVitePluginOptionsBase, PresetInput } from './types'

/** 内置日志标记 → 生成器日志模式 */
const BUILTIN_LOG_MODE = {
  'log-tree': 'tree',
  'log-json': 'json'
} as const

/**
 * 增强包运行时数据的虚拟模块
 * @description 增强包在 node_modules 里，无法静态 import 项目中的生成文件，
 *              因此路由元信息（`patterns` / `names`）由主包经虚拟模块提供。
 *              dev 与 build 都走同一条 resolveId/load 通道，用户无需额外导入。
 */
const META_VIRTUAL_ID = 'virtual:onoxm-auto-router/meta'
/** `\0` 前缀：避免其他插件再处理这个 id */
const META_RESOLVED_ID = '\0' + META_VIRTUAL_ID

/** 各框架对应的增强包名，仅用于「装了包却没传 preset」的提示 */
const ENHANCEMENT_PACKAGE = {
  react: '@onoxm/auto-router-preset-react',
  vue: '@onoxm/auto-router-preset-vue'
} as const

/** 依赖声明字段：npm / pnpm / yarn 都可能写在不同字段里 */
const DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies'
] as const

/** 纯类型 import：剥离 `routeConfig` 后只剩它时，普通 `<script>` 应整体删除 */
const TYPE_IMPORT_PATTERN =
  /import\s+type\s+[\s\S]*?\s+from\s+['"][^'"]+['"]\s*;?/g

const isTrivialVueScript = (content: string): boolean =>
  content
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\r\n]*/g, '')
    .replace(TYPE_IMPORT_PATTERN, '')
    .trim() === ''

/**
 * 删除剥离后已无运行时内容的普通 `<script>` 块
 * @description Vue SFC 同时存在普通 `<script>` 与 `<script setup>` 时，普通块
 *              必须提供默认导出。迁移写入的 `routeConfig` 被 transform 剥离后，
 *              普通块只剩类型 import，保留它会让 `@vitejs/plugin-vue` 生成的
 *              模块缺少 default 导出（`MISSING_EXPORT`）。只删除确实没有值的块。
 */
function removeEmptyPlainVueScriptBlocks(source: string): string {
  const blocks = findVueScriptBlocks(source)
  let output = source
  // 从后往前删除，保证前面块记录的偏移仍然有效
  for (let index = blocks.length - 1; index >= 0; index--) {
    const block = blocks[index]
    if (!isTrivialVueScript(block.content)) continue

    const tagStart = source.lastIndexOf('<script', block.start)
    if (tagStart < 0) continue
    const openTag = source.slice(tagStart, block.start)
    if (openTag.includes('setup')) continue

    const closeStart = source.indexOf('</script', block.end)
    if (closeStart < 0) continue
    const closeEnd = source.indexOf('>', closeStart)
    if (closeEnd < 0) continue

    output = output.slice(0, tagStart) + output.slice(closeEnd + 1)
  }
  return output
}

/**
 * 项目是否声明了某个依赖
 * @description 只读用户项目的 `package.json`，不尝试 `require.resolve` —— 后者在
 *              pnpm 严格 node_modules 结构下容易受提升位置影响，且这里只需要
 *              「用户装了增强包」这个弱信号。
 */
const declaresDependency = (projectRoot: string, name: string): boolean => {
  const manifestPath = join(projectRoot, 'package.json')
  if (!existsSync(manifestPath)) return false

  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as Record<
      string,
      unknown
    >
    return DEPENDENCY_FIELDS.some(field => {
      const deps = manifest[field]
      return (
        typeof deps === 'object' && deps !== null && name in (deps as object)
      )
    })
  } catch {
    return false
  }
}

/**
 * 序列化 meta 虚拟模块
 * @description 只输出运行时解析对象形态所需的数据；生成内容随路由结构变化，
 *              与 `.d.ts` 中的类型取自同一份 `RouteMeta`。
 */
const serializeMeta = (meta: RouteMeta | null): string => {
  const paths = JSON.stringify(meta?.paths ?? [])
  const patterns = JSON.stringify(meta?.patterns ?? {})
  const names = JSON.stringify(meta?.names ?? {})
  return `export const paths = ${paths}
export const patterns = ${patterns}
export const names = ${names}
export default { paths, patterns, names }
`
}

const isBuiltinLogPreset = (value: unknown): value is BuiltinLogPreset => {
  if (typeof value !== 'object' || value === null) return false
  const kind = (value as { kind?: unknown }).kind
  return kind === 'log-tree' || kind === 'log-json'
}

/**
 * 拆分 preset 配置
 * @description 内置日志标记交给 preset runner，与用户 preset 共享同一道
 *              元信息指纹闸门（仅在路由结构变化时输出）；旧 `log` 选项保持
 *              **每次生成都打印**的原有行为。两者同时配置直接抛错。
 */
const normalizePresetInput = (
  input: OnoVitePluginOptionsBase['preset'],
  legacyLog: LogMode
): {
  presets: Preset[] | null
  logMode: LogMode
  previewMode: 'tree' | 'json' | null
} => {
  const entries: PresetInput[] =
    input == null ? [] : Array.isArray(input) ? input : [input]
  const presets: Preset[] = []
  let markerMode: 'tree' | 'json' | null = null

  entries.forEach((entry, index) => {
    if (isBuiltinLogPreset(entry)) {
      const mode = BUILTIN_LOG_MODE[entry.kind]
      if (markerMode !== null) {
        throw new Error(
          markerMode === mode
            ? `Duplicate log preset: log.${mode} is configured more than once.`
            : `Conflicting log presets: log.${markerMode} and log.${mode} cannot be used together.`
        )
      }
      markerMode = mode
      return
    }

    if (typeof entry !== 'function') {
      throw new Error(
        `Invalid preset at index ${index}: expected a preset function or log.tree / log.json.`
      )
    }
    presets.push(entry)
  })

  if (markerMode !== null && legacyLog !== false) {
    throw new Error(
      `Duplicate log configuration: the "log" option is "${legacyLog}" while preset contains log.${markerMode}. Use only one of them.`
    )
  }

  return {
    presets: presets.length > 0 ? presets : null,
    // 内置日志标记由执行器自行闸门输出，不开启全局 logger 模式，
    // 因此内容编辑时连诊断行都不会打印；旧 `log` 选项维持原行为
    logMode: legacyLog,
    previewMode: markerMode
  }
}

/**
 * 文件是否位于目录之下
 * @description transform 剥离只处理页面目录里的模块；`relative` 同时挡住同名前缀目录
 */
const isUnderDirectory = (filePath: string, baseDir: string): boolean => {
  const rel = relative(baseDir, filePath)
  return !!rel && !rel.startsWith('..') && !isAbsolute(rel)
}

/**
 * 解析迁移模式
 * @description 选项 `'dry-run'` 与 CLI `--dry-run` 等价；CLI 开关只在迁移已
 *              开启（`true`）时生效。Vite 会拒绝未知选项，因此需要写成
 *              `vite build -- --dry-run`（`--` 之后的参数仍会出现在 process.argv）
 */
export const resolveMigrateConfig = (
  option: MigrateConfigSetting | undefined,
  argv: readonly string[]
): MigrateConfigSetting => {
  if (!option) return false
  const dryRun = argv.includes('--dry-run')
  if (option === true) return dryRun ? 'dry-run' : true
  if (option === 'dry-run') return 'dry-run'
  return dryRun ? { ...option, dryRun: true } : option
}

export function createVitePlugin(framework: 'react' | 'vue') {
  return function onoVitePluginAutoRoutes(options?: OnoVitePluginOptionsBase) {
    let generationParams: GenerateRoutesTemplateParams | null = null
    let virtualCode: string | null = null
    let resolvedRoutesPath: string | null = null
    let devServer: ViteDevServer | null = null
    let presetRunner: PresetRunner | null = null
    /** 最近一轮路由元信息，供 meta 虚拟模块读取 */
    let latestMeta: RouteMeta | null = null
    /** 构建（而非 dev server）时，生成失败必须让构建失败，不能降级成日志 */
    let isBuildCommand = false
    /** 页面 import 的独立配置模块（绝对路径，POSIX 风格），供 HMR 判断变更 */
    let trackedConfigModules = new Set<string>()
    /** 页面目录绝对路径与页面组件扩展名（configResolved 后可用） */
    let stripPagesDir: string | null = null
    let stripPageExts: readonly string[] = []

    const {
      pagesDir = DEFAULT_PAGES_DIR,
      keepHome = DEFAULT_KEEP_HOME,
      keepRoot = DEFAULT_KEEP_ROOT,
      lazy = DEFAULT_LAZY,
      configPattern = DEFAULT_CONFIG_PATTERN,
      routeConfig,
      migrateConfig = false,
      log: logHmr = false,
      injectTypes = DEFAULT_INJECT_TYPES,
      typesDir,
      preset
    } = options || {}

    // 在创建插件时就校验：非法导出名不该等到第一次生成才暴露。
    // 关闭时（undefined / false）返回 null，后续所有分支都不读页面内容。
    /** transform 剥离：开关关闭时为 null，不做任何文件读取/改写 */
    const routeConfigExportName = resolveRouteConfigExportName(routeConfig)

    // 迁移的产物就是页面内联配置：没有开启 routeConfig 时迁移无处落脚，
    // 静默忽略会让用户以为功能生效了，因此在创建插件时直接报错
    const migrateMode = resolveMigrateConfig(migrateConfig, process.argv)
    if (migrateMode && !routeConfigExportName) {
      throw new Error(
        'The "migrateConfig" option requires "routeConfig" to be enabled ' +
          '(set `routeConfig: true` or a custom export name).'
      )
    }

    // 内置日志标记交给执行器做「结构变化」闸门；空数组等价于不传，不创建执行器
    const {
      presets: activePresets,
      logMode,
      previewMode
    } = normalizePresetInput(preset, logHmr)

    const virtualId = `virtual:onoxm-auto-router/${framework}`

    /**
     * 统一的生成入口
     * @description 首次生成（buildStart）与 HMR 增量重建都走这里，避免 preset 在
     *              HMR 路径上被漏掉。preset 抛错时向上抛出：dev 由调用方记日志，
     *              build 让构建失败。
     */
    const generateWithPresets = async (
      params: GenerateRoutesTemplateParams
    ) => {
      const output = await generateRoutesTemplate(params)
      trackedConfigModules = output.routeConfigModules
      if (presetRunner) {
        const result = await presetRunner.run(output)
        latestMeta = result.meta
        // 路由结构变化时元信息模块的消费方（增强包）需要重新执行；
        // 内容未变时 Vite 自己也会命中缓存，这里只在真正执行过 preset 时重载
        if (result.ran && devServer) {
          const mod = devServer.moduleGraph.getModuleById(META_RESOLVED_ID)
          if (mod) devServer.reloadModule(mod)
        }
      }
      return output
    }

    const controller = createHmrController({
      framework,
      pagesDir,
      configPattern,
      // 迁移可以单独指定 glob；这些扩展名变化时也要触发重建
      migrateConfigPattern: migrateMode
        ? typeof migrateMode === 'object'
          ? (migrateMode.configPattern ?? configPattern)
          : configPattern
        : undefined,
      getResolvedParams: () => generationParams,
      generate: generateWithPresets,
      invalidateCache: invalidateFileCache,
      isRouteConfigModule: file => trackedConfigModules.has(normalizePath(file))
    })

    // 必须显式注解为 Plugin：`satisfies Plugin` 只做校验、不改变推导结果，
    // TS 会把返回类型展开成字面量类型，并把 resolveId/load 的 this 参数写成
    // `import('rolldown').PluginContext`（vite 8 的 Plugin 继承自 rolldown）。
    // rolldown 不是本包的依赖，消费端在 skipLibCheck: false 下会直接 TS2307。
    const plugin: Plugin = {
      name: 'onoxm-vite-plugin-auto-router',
      // 必须排到 @vitejs/plugin-react / @vitejs/plugin-vue 之前：
      // transform 剥离要在框架编译前删除 `routeConfig`，否则导出已经进了产物
      enforce: 'pre',
      config() {
        return {
          optimizeDeps: {
            // 虚拟模块不能在预打包阶段解析；两个增强包的 `/navigation` 入口
            // 都会 import meta 虚拟模块，同样必须交给 Vite 的原生模块管道
            exclude: [
              virtualId,
              META_VIRTUAL_ID,
              '@onoxm/auto-router-preset-react/navigation',
              '@onoxm/auto-router-preset-vue/navigation'
            ]
          }
        }
      },
      configResolved(resolvedConfig: ResolvedConfig) {
        const projectRoot = resolvedConfig.root
        const formattedPagesDir = formatPagesDir(pagesDir)

        isBuildCommand = resolvedConfig.command === 'build'
        setLoggerOptions({ mode: logMode })

        // transform 剥离只处理页面组件；扩展名与生成流程共用 adapter，
        // 避免 `.tsx` / `.vue` 各维护一份
        stripPagesDir = normalizePath(resolve(projectRoot, formattedPagesDir))
        stripPageExts = Object.values(
          frameworkAdapters[framework].componentExts
        )

        // 增强包只有被 `preset` 消费时才会生成类型；装了包却忘了传配置时，
        // `Link` 只是退化成宽类型 —— 不报错、不提示的话极难排查，因此这里给一行
        // 可观测提示（不改变任何运行时行为）
        if (activePresets === null) {
          const enhancement = ENHANCEMENT_PACKAGE[framework]
          if (declaresDependency(projectRoot, enhancement)) {
            warn(
              `Detected ${enhancement} but the "preset" option is missing. ` +
                `Add \`import { preset } from '${enhancement}'\` (Node-safe root entry) ` +
                `and pass \`preset\` to the plugin options to enable typed routes.`
            )
          }
        }

        const isTs = useTs(projectRoot)
        // 生成器内部同样用未归一化的绝对路径渲染 log 预览，
        // 这里保留原值传给 preset runner，保证 log.tree / log.json 内容与旧 log 一致
        const routesPath = formatRoutesFile(framework, projectRoot, isTs)
        resolvedRoutesPath = normalizePath(routesPath)

        // 类型文件位置：显式 `typesDir` 优先，未配置时从 pagesDir 向上探测
        // `vite-env.d.ts`。越出项目根属于配置错误，直接抛出（不吞进 warn）
        const resolvedTypesDir = resolveTypesDir(projectRoot, {
          pagesDir: formattedPagesDir,
          typesDir
        })

        // TS 项目：向 `vite-env.d.ts` 注入虚拟模块的 types 引用（不依赖任何生成
        // 文件）；增强包的模块增强另写在同目录的 `onoxm-auto-router.d.ts`，由 preset
        // 负责产出，位置在 tsconfig include 内，无需额外引用。
        // 注入会改写用户受版本控制的文件，因此提供 injectTypes: false 关闭
        if (isTs && injectTypes) {
          ensureVirtualModuleTypes(projectRoot, { typesDir: resolvedTypesDir })
        }

        generationParams = {
          framework,
          pagesDir: formattedPagesDir,
          projectRoot,
          keepHome,
          keepRoot,
          lazy,
          configPattern,
          routeConfig,
          migrateConfig: migrateMode,
          // 只有旧 `log` 选项驱动生成器内置打印；内置 log.tree / log.json
          // 由 preset runner 在指纹变化时渲染，避免页面内容编辑也刷屏
          log: logHmr,
          onCodeGenerated: (code: string) => {
            const codeChanged = virtualCode !== code
            virtualCode = code
            // 生成代码有变化才重载虚拟模块：组件内容编辑不改变路由表时，
            // 交由 Vite 原生 HMR（Fast Refresh）处理，避免不必要的整页刷新
            if (codeChanged && devServer && resolvedRoutesPath) {
              const mod =
                devServer.moduleGraph.getModuleById(resolvedRoutesPath)
              if (mod) {
                devServer.reloadModule(mod)
              }
            }
          }
        }

        // preset 需要 resolved 后的项目根与页面目录，因此只能在 configResolved
        // 阶段创建；指纹状态随实例存活，dev server 重启后首次生成一定执行。
        // 只配置了 log.tree / log.json 时同样需要执行器：它们由指纹闸门控制输出
        presetRunner =
          activePresets || previewMode
            ? createPresetRunner({
                presets: activePresets ?? [],
                framework,
                projectRoot,
                pagesDir: formattedPagesDir,
                typesDir: resolvedTypesDir,
                // 对外暴露稳定的虚拟模块 id，而不是磁盘上的内部路径
                routesFile: virtualId,
                // 预览需要磁盘上的内部路径（与旧 log 输出保持一致）
                routesPath,
                preview: previewMode,
                // 与 ensureVirtualModuleTypes 保持同一开关语义：非 TS 项目不注入
                injectTypes: isTs && injectTypes,
                // JS 项目跳过 preset 产出的 `.d.ts`，避免留下无法消费的类型文件
                typesEnabled: isTs
              })
            : null

        controller.resolvePaths(projectRoot)
      },
      async buildStart() {
        if (!generationParams) return
        try {
          await generateWithPresets(generationParams)
        } catch (err) {
          // dev 下容错：不该因为页面目录还没建好就阻塞 dev server
          if (!isBuildCommand) {
            logError('Failed to generate routes:', err)
            return
          }
          // build 下不容错：吞掉错误会让产物里只剩一句占位注释
          // （`// routes not ready yet`），而 `vite build` 依然以退出码 0 成功
          // —— 路由全空、运行时报错，且「配置写错了」与「路由是空的」之间的
          // 因果链被切断。让构建直接失败，把错误交回给用户
          throw err
        }
      },
      resolveId(id) {
        if (id === META_VIRTUAL_ID) return META_RESOLVED_ID
        if (!resolvedRoutesPath) return
        if (id === virtualId) {
          return resolvedRoutesPath
        }
        // plugin-react 的 Fast Refresh 会向包含 react import 的模块注入对自身的
        // import（__vite_react_currentExports）。虚拟模块在磁盘上没有对应文件，
        // 必须在这里接住自引用，否则 import-analysis 解析时报 "Does the file exist?"
        const [cleanId, query] = id.split('?')
        if (normalizePath(cleanId) === resolvedRoutesPath) {
          return query ? `${resolvedRoutesPath}?${query}` : resolvedRoutesPath
        }
      },
      load(id) {
        if (id === META_RESOLVED_ID) return serializeMeta(latestMeta)
        if (!resolvedRoutesPath) return
        const cleanId = id.split('?')[0]
        if (cleanId === resolvedRoutesPath) {
          return virtualCode ?? '// routes not ready yet'
        }
      },
      /**
       * transform 剥离
       * @description 从页面产物中整条删除 `routeConfig` 导出：产物与手写配置表一致，
       *              页面模块只剩默认导出的组件，React Fast Refresh 不再退化为整页刷新。
       *              - 只处理页面目录里的组件文件；带 query 的子模块（`?vue&type=script`）跳过
       *              - 复用 `extractInlineRouteConfig`，提取与剥离取自同一次顶层扫描；
       *                形状不符 / 引用顶层定义时不剥离（后者的报错由生成阶段负责）
       *              - 独立配置模块写法只删页面的导出，import 由生成文件复制
       *              - 关闭时直接返回，不读源码、不改写任何模块
       */
      transform(code: string, id: string) {
        if (!routeConfigExportName || !stripPagesDir) return
        if (id.includes('?')) return

        const filePath = normalizePath(id)
        const ext = stripPageExts.find(item => filePath.endsWith(item))
        if (!ext) return
        if (!isUnderDirectory(filePath, stripPagesDir)) return

        const result = extractInlineRouteConfig(
          code,
          routeConfigExportName,
          ext === '.vue'
        )
        // 独立模块写法同样要剥离页面的导出（import 语句保留，组件可能仍在用）
        if (
          (result.status !== 'ok' && result.status !== 'imported') ||
          result.strip.length === 0
        ) {
          return
        }

        let output = code
        // 从后往前删除，前面的偏移才不会失效。
        // 保留区间内的换行：不给 sourcemap 时，行号仍与源文件对齐，
        // 后续编译错误 / 运行时堆栈不会整体偏移。
        const ranges = [...result.strip].sort((a, b) => b.start - a.start)
        for (const range of ranges) {
          const kept = code
            .slice(range.start, range.end)
            .replace(/[^\r\n]/g, '')
          output = output.slice(0, range.start) + kept + output.slice(range.end)
        }
        const finalCode =
          ext === '.vue' ? removeEmptyPlainVueScriptBlocks(output) : output
        return { code: finalCode, map: null }
      },
      // 注意：这里绝不能返回“清理函数”。Vite 会在内部中间件安装完成后立即调用
      // configureServer 返回的 post hook（用于注册自定义中间件，而非 server 关闭钩子），
      // 若在其中置空 devServer，启动后 HMR 将永远失效
      configureServer(server) {
        devServer = server
      },
      hotUpdate(options: HotUpdateOptions) {
        // 只调度路由重建，不返回过滤后的模块列表：
        // 组件内容编辑由 Vite 原生 HMR（Fast Refresh）接管，
        // 路由表实际变化时由 onCodeGenerated 重载虚拟模块
        controller.scheduleRebuild(options.file)
      }
    }

    return plugin
  }
}
