/**
 * 路由构建模块（纯函数层）
 * @description 负责将扫描到的 {组件路径, 组件占位符} 和 {配置路径, PageConfig} 映射
 *              转换为最终的 RouteObject[] 数组。
 *              处理流程：createBaseRoutes → formatRoutes → replacePaths
 *              所有函数都是纯函数：输入 → 输出，无副作用，无文件 I/O。
 *              框架差异（React/Vue）通过 FrameworkConfig 配置对象统一驱动。
 *              路由树构建与格式化逻辑在 ./route-tree.ts 中。
 */

import { extractIdentifier, replaceBracketsWithColon } from '../utils'
import {
  extractGroupChain,
  formatPageModule,
  getAncestorDirs,
  getCompPathFromConfig,
  getLayoutDir,
  getRawDirFromConfig,
  getRawPathFromConfig,
  isGroupSegment,
  isLayoutPath,
  isPathlessLayoutDir,
  normalizePath,
  stripGroupSegments
} from './route-paths'
import {
  assertNoDuplicatePaths,
  assertNoGroupedNotFound,
  handleRootRoute,
  processRoutes
} from './route-tree'
import type { PageConfigBase } from './scanner'

// 注：路径工具（route-paths）、转换函数（route-transforms）与路由树构建（route-tree）
// 已拆分为独立文件，**不再从本文件转发**。这层 re-export 在生产代码里只有 `replacePaths`
// 一个消费方（generator，现已直引 route-transforms），其余 10 个名字的消费者是
// packages/test 的 routes 用例 —— 转发会掩盖各符号真实的归属模块，也让「谁依赖谁」看不出
// 方向。测试已改为直引真实模块，转发层随之删除。

// ============================================================================
// 类型定义
// ============================================================================

export interface RouteObject {
  /**
   * 路由路径
   * @description 可选而非必填：React 的 index 路由由 `route-transforms` 产出为
   *              `{ index: true, element }`，其中没有 `path`；Vue 的 index 路由
   *              `path` 为空串。读到 `undefined` 的消费点需自行兜底
   *              （`preview` 用 `path || '/'`）。
   */
  path?: string
  index?: boolean
  element?: unknown
  component?: unknown
  children?: RouteObject[]
  type?: 'single' | 'wrap'
  replacePath?: string
  /**
   * 分组链
   * @description 所在分组目录的名字（按层级顺序，去掉外层括号），如
   *              `order/(detail)/x` → `['detail']`。分组段不进入最终 `path`
   *              （见 `stripGroupSegments`），该字段仅供组内布局挂载与预览展示
   *              使用；无分组时不写入。
   */
  groupChain?: string[]
  /**
   * 逐层布局链
   * @description 覆盖该路由的 `__layout__` 列表，**由外到内**（`dir === ''` 表示 pages
   *              根布局，排首位）。布局不占 URL 段、也不生成独立路由，仅在容器构造
   *              阶段用来给目录节点挂 `element` 与布局配置。与 `groupChain` 一样属于
   *              内部元数据，不得进入生成产物。
   */
  layoutChain?: RouteLayout[]
  /**
   * 覆盖该路由的布局文件路径（相对项目根，由外到内）
   * @description 与 `layoutChain` 同源，但只保留文件路径。分组布局被容器「消费」后
   *              会从成员的 `layoutChain` 上摘掉，`layoutFiles` 则始终保留完整链，
   *              供 0.12.x 的 preset 元信息直接消费。内部字段，下发模板前剥离。
   */
  layoutFiles?: string[]
  /**
   * 目录容器标记
   * @description 由 `__layout__` 织入的目录节点带此标记：它的 `element`/`component`
   *              是**布局组件**，必须留在节点自身，不能像普通页面那样下推到 index 子路由
   *              （否则布局会变成 index 页的 element，外壳失效）。与 `groupChain` 一样
   *              属于内部元数据，下发模板前剥离。
   */
  isLayout?: boolean
  isRoot?: boolean
  [key: string]: unknown
}

/**
 * 布局描述：一个 `__layout__` 文件转成的「目录容器信息」
 * @description 阶段 1 只负责识别与配对 —— 布局文件本身**不产出路由**，而是转成此描述
 *              并由 `createBaseRoutes` 挂到同目录（及更深目录）的路由 `layoutChain` 上。
 */
export interface RouteLayout {
  /** 布局所在的物理目录（相对 pagesDir，带前导斜杠；pages 根为 `''`） */
  dir: string
  /** 布局组件在 `pagesComponent` 中的占位 key */
  component: string
  /** 布局文件的占位 key 对应的源文件路径（相对项目根） */
  compPath: string
  /** 布局配置文件的属性（`type` 由校验阶段拦截，不在此处过滤） */
  config: PageConfigBase
}

export interface FrameworkConfig {
  componentKey: string
  /**
   * 组件扩展名，按 TS / JS 分别给出
   * @description 取代原先 `string[]` 的「索引 0 是 ts、1 是 js」隐式契约 ——
   *              后者靠位置约定维护，Vue 只有 `.vue` 一个元素时还要靠
   *              `?? componentExts[0]` 兜底，顺序一旦改动就会静默取错扩展名。
   */
  componentExts: { ts: string; js: string }
  notFoundPath: string
  indexKey: string
  indexValue: string | boolean
  normalizedIndexExts: string[]
  checkComponentExists?: boolean
  /**
   * 不占 URL 段的布局容器自身的 `path` 取值
   * @description React Router 用「没有 path 的 layout route」表达不占段容器，故 React 不给；
   *              vue-router 的 RouteRecordRaw 要求 path 必填，只能写空串。
   *              两种写法表达同一件事，差异在此登记，不在织入逻辑里分叉。
   */
  pathlessLayoutPath?: string
}

// ============================================================================
// 创建基础路由（从组件和配置映射生成）
// ============================================================================

export interface CreateBaseRoutesInput {
  pagesComponent: Record<string, string>
  pagesConfig: Record<string, PageConfigBase>
  pagesDir: string
  isTs: boolean
  keepHome: boolean
  keepRoot: boolean
  config: FrameworkConfig
  configPattern: string
  /** 预计算的 identifier，避免重复调用 extractIdentifier */
  identifier?: string
}

/** 扫描产出的单条「页面候选」：组件路径、原始路径与配对的配置 */
interface PageEntry {
  configPath: string
  pageConfig: PageConfigBase
  compPath: string
  rawPath: string
}

/** 原始路径 / 布局目录 → 最终路由 path：先剥分组段，再把 `[x]` 转成 `:x` */
const toRoutePath = (rawPath: string): string =>
  replaceBracketsWithColon(stripGroupSegments(rawPath))

/**
 * 断言配置里没有空串 `path`
 * @description 空串在配置里**不表达任何意图**：路由 path 恒由目录派生（分组目录则无段），
 *              而下游 `replacePath` 只在**真值**时才生效 —— 写 `path: ''` 既不改路径、
 *              也不改产物，此前是一处**静默无效**的配置。这类「看起来表了态、实际什么都
 *              没发生」的字段正是本仓库一贯直接报错的场景（同 `type` / `asIndex` 在布局
 *              配置里的处理），且 Vue 侧更险：`path: ''` 在 vue-router 里本是合法写法
 *              （空 path 子路由精确匹配父路径），照搬进配置会被误当成「原生用法」。
 *              可行出口按文件种类不同，故由调用方传入 `hint`，报错格式只留这一个维护点。
 */
const assertNoEmptyPath = (
  configPath: string,
  config: PageConfigBase,
  hint: string
): void => {
  const { path } = config
  if (typeof path !== 'string' || path !== '') return

  throw new Error(
    `"path" cannot be an empty string: "${configPath}" sets path: "". ${hint}`
  )
}

/** 页面配置写空串 path 的出口提示 */
const PAGE_EMPTY_PATH_HINT =
  'An empty path has no effect — a page\'s route path is always derived from its directory. Remove the field; use "asIndex: true" if the page should match its own path exactly; delete the config file (config files are optional) if you meant to disable it.'

/** 布局配置写空串 path 的出口提示 */
const LAYOUT_EMPTY_PATH_HINT =
  'An empty path has no effect — a container\'s path is always derived from its directory (a group directory has none). Remove the field, or write a literal segment (e.g. path: "/user") if the container should occupy one.'

/**
 * 收集布局文件并校验用法，收敛成「目录 → 容器信息」
 * @description 布局文件**不产出独立路由**，而是按**物理目录**收敛成容器信息（见 RouteLayout）。
 *              收集是「同一目录被多个布局占用」这类问题的唯一可见点 —— 一旦收敛成一个
 *              目录项，后来的布局就会静默覆盖先前的，用户完全看不出哪个生效了。
 *              因此五条布局校验都在此完成：
 *              1. 同一目录出现多个布局文件；
 *              2. 布局配置里写了 `type`（「是不是外壳」已由布局文件是否存在决定，
 *                 配置不再表达这件事）；
 *              3. 纯分组目录（整条目录链都是 `(name)`）的布局配置用了 `[currentPath]`
 *                 —— 该目录没有目录名派生的 URL 段，占位符只能退化成空串；
 *              4. 布局配置里写了 `asIndex` —— 布局本身就是外壳，不存在「把自己下推成
 *                 index 子路由」这件事，静默忽略会让人误以为配置生效了；
 *              5. 布局配置里写了空串 `path` —— 见 `assertNoEmptyPath`。
 *              根布局与 `__root__` 的冲突依赖 `isRoot` 语义，放在调用方产出路由之后。
 */
const collectLayouts = (
  entries: PageEntry[],
  pagesComponent: Record<string, string>,
  pagesDir: string
): Map<string, RouteLayout> => {
  // 先按目录聚齐候选再收敛：直接写 Map 会让同目录的后一个布局覆盖前一个，
  // 「多布局」这个错误就被掩盖掉了
  const candidatesByDir = new Map<
    string,
    { compPath: string; configPath: string; config: PageConfigBase }[]
  >()

  for (const { compPath, configPath, pageConfig, rawPath } of entries) {
    if (!isLayoutPath(rawPath)) continue

    // 空串 path 是误写而非「显式声明不占段」：不占段由分组目录表达，配置里的空串
    // 只会被下游的真值判断丢掉（见 assertNoEmptyPath）
    assertNoEmptyPath(configPath, pageConfig, LAYOUT_EMPTY_PATH_HINT)

    const dir = getLayoutDir(rawPath)
    const candidates = candidatesByDir.get(dir) ?? []
    candidates.push({ compPath, configPath, config: pageConfig })
    candidatesByDir.set(dir, candidates)
  }

  const layoutMap = new Map<string, RouteLayout>()
  for (const [dir, candidates] of candidatesByDir) {
    if (candidates.length > 1) {
      throw new Error(
        `Multiple layout files resolve to the same directory "${
          dir === '' ? pagesDir : dir
        }": ${candidates
          .map(candidate => candidate.compPath)
          .join(', ')}. Each directory can contain at most one layout.`
      )
    }

    const { compPath, configPath, config: layoutConfig } = candidates[0]

    if (layoutConfig.type !== undefined) {
      throw new Error(
        `"type" is not allowed in a layout config file: "${configPath}" sets type: "${String(
          layoutConfig.type
        )}". A layout is always a shell — remove the field.`
      )
    }

    if (layoutConfig.asIndex !== undefined) {
      throw new Error(
        `"asIndex" is not allowed in a layout config file: "${configPath}". A layout is always a shell — remove the field.`
      )
    }

    // 整条目录链都是 `(name)` 时没有任何目录名派生的 URL 段，`[currentPath]` 只能退化成
    // 空串；这类目录要自定义 URL 段必须写死字面量（如 path: '/user'），故直接报错
    const hasDerivedSegment = dir
      .split('/')
      .filter(Boolean)
      .some(segment => !isGroupSegment(segment))
    if (
      dir !== '' &&
      !hasDerivedSegment &&
      typeof layoutConfig.path === 'string' &&
      layoutConfig.path.includes('[currentPath]')
    ) {
      throw new Error(
        `"[currentPath]" cannot be used in a layout config inside a route group: "${configPath}" sets path: "${layoutConfig.path}". A group directory has no derived path — use a literal path instead.`
      )
    }

    layoutMap.set(dir, {
      dir,
      component: pagesComponent[compPath],
      compPath,
      config: layoutConfig
    })
  }

  return layoutMap
}

/**
 * 根据扫描到的组件和配置文件映射，生成基础路由数组
 * @description 纯函数：仅依赖输入参数，无副作用
 */
export const createBaseRoutes = (
  input: CreateBaseRoutesInput
): (RouteObject & { isRoot?: boolean })[] => {
  const {
    pagesComponent,
    pagesConfig,
    pagesDir,
    isTs,
    keepHome,
    keepRoot,
    config,
    configPattern,
    identifier: precomputedIdentifier
  } = input

  const identifier = precomputedIdentifier ?? extractIdentifier(configPattern)

  // 先做一轮「存在性 + 原始路径」预计算：布局收集与路由产出用的是同一套判定，
  // 分两份写会在「存在性 / 布局 / 分组」这几个条件上各自漂移
  const entries = formatPageModule(
    pagesComponent,
    pagesConfig,
    isTs,
    config,
    identifier
  )
    .map(([configPath, pageConfig]) => ({
      configPath,
      pageConfig,
      compPath: getCompPathFromConfig(configPath, isTs, config, identifier),
      rawPath:
        getRawPathFromConfig(configPath, `/${pagesDir}`, isTs, identifier) ||
        '/'
    }))
    // 组件存在性判定只留这一处：布局收集与路由产出都消费 entries，
    // 各写一份会在「什么算存在」上悄悄漂移
    .filter(
      entry =>
        !config.checkComponentExists || Boolean(pagesComponent[entry.compPath])
    )

  // 布局文件**不生成独立路由**，先按物理目录收敛成容器信息（含「同目录多布局」等校验，
  // 见 collectLayouts）
  const layoutMap = collectLayouts(entries, pagesComponent, pagesDir)

  const result: (RouteObject & { isRoot?: boolean })[] = []

  for (const { configPath, pageConfig, compPath, rawPath } of entries) {
    if (isLayoutPath(rawPath)) continue

    assertNoEmptyPath(configPath, pageConfig, PAGE_EMPTY_PATH_HINT)

    // wrap 页面自己就是外壳（吞掉 index 层），`asIndex` 想让页面被下推成 index 子路由
    // —— 两者语义互斥，静默取一个会让配置看起来生效了，故直接报错
    if (pageConfig.type === 'wrap' && pageConfig.asIndex !== undefined) {
      throw new Error(
        `"asIndex" cannot be combined with "type: 'wrap'": "${configPath}" sets both. A wrap page is already a shell — remove one of them.`
      )
    }

    // 分组目录 `(name)` 不占 URL 段：在派生阶段就剥掉分组段，让 `order/(detail)/x`
    // 与 `order/x` 得到完全一致的最终路径与树形（建树、判重、`[currentPath]` 都只认
    // 最终路径）。分组归属不丢，另挂到 `groupChain` 上供组内布局使用。
    const groupChain = extractGroupChain(rawPath)
    const processedPath = toRoutePath(rawPath)
    const routePath = normalizePath(
      processedPath,
      keepHome,
      keepRoot,
      config.notFoundPath
    )

    // 逐层布局按**物理目录**的祖先链由外到内取（根布局 `dir === ''` 自然排首位）：
    // 分组段在此保留，`(detail)/__layout__` 只作用于 `(detail)` 目录下的文件
    const layoutChain = getAncestorDirs(
      getRawDirFromConfig(configPath, `/${pagesDir}`)
    )
      .map(dir => layoutMap.get(dir))
      .filter((layout): layout is RouteLayout => Boolean(layout))

    const { path: replacePath, ...rest } = pageConfig
    const layoutFiles = layoutChain.map(layout =>
      layout.compPath.replace(/^\/+/, '')
    )

    result.push(
      Object.assign(
        {
          path: routePath,
          isRoot: keepRoot ? false : processedPath === '/__root__',
          [config.componentKey]: pagesComponent[compPath],
          ...rest
        },
        replacePath ? { replacePath } : {},
        groupChain.length > 0 ? { groupChain } : {},
        layoutChain.length > 0 ? { layoutChain } : {},
        layoutFiles.length > 0 ? { layoutFiles } : {}
      )
    )
  }

  // 根布局接替 `__root__`：两者并存会产出两个根容器。必须在此报错，否则用户只会看到
  // `handleRootRoute` 那句与真实原因无关的「不允许存在多个根路由」。
  // 判定用 `isRoot` 而不是直接找文件名，是为了让 `keepRoot: true` 自然放行 ——
  // 该选项下 `__root__` 已降级为普通路由，与根布局不构成冲突
  if (layoutMap.has('') && result.some(route => route.isRoot)) {
    throw new Error(
      `A root layout cannot coexist with "__root__": both would act as the root container. Remove "${pagesDir}/__layout__" or "${pagesDir}/__root__", or set keepRoot: true to keep "__root__" as a plain route.`
    )
  }

  return result
}

// ============================================================================
// 织入布局（`__layout__` → 目录容器）
// ============================================================================

/**
 * 拆分布局配置：`path` 单独取出作为容器的 `replacePath`，`type` 丢弃
 * @description `type`（'single' | 'wrap'）在布局上没有意义 —— 布局本身就是外壳，
 *              `collectLayouts` 已对其报错。这里仍丢弃，是为了让绕过 `createBaseRoutes`
 *              直接调用本函数时也不会把冗余字段写进容器节点。
 *              `replacePath` 只接受字符串，其余类型视为未设置。
 */
const splitLayoutConfig = (
  layoutConfig: PageConfigBase
): { rest: Record<string, unknown>; replacePath?: string } => {
  const { path: replacePath, type: _type, ...rest } = layoutConfig
  return {
    rest,
    replacePath: typeof replacePath === 'string' ? replacePath : undefined
  }
}

/**
 * 由布局描述构造容器节点（不含 `path`）
 * @description 三类容器（占段目录、不占段分组目录、pages 根）的 element/布局配置/
 *              `replacePath`/`isLayout` 处理完全一致，差异只在调用方补不补
 *              `path`、`isRoot`、`groupChain`。集中在此，避免同一套拆分配置的逻辑
 *              在三处各写一遍后各自漂移。
 *              `children` 预置为空数组：容器要靠它承接子路由，多处在 `children` 上
 *              直接 push，缺省会导致子路由被静默丢弃。
 */
const buildLayoutContainer = (
  layout: RouteLayout,
  config: FrameworkConfig
): RouteObject => {
  const { rest, replacePath } = splitLayoutConfig(layout.config)
  return {
    [config.componentKey]: layout.component,
    ...rest,
    ...(replacePath ? { replacePath } : {}),
    isLayout: true,
    children: []
  }
}

/**
 * 把 `layoutChain` 描述织成真正的路由容器
 * @description 入参是 `createBaseRoutes` 产出的扁平路由（每条页面路由带 `layoutChain`）。
 *              本函数把布局转成**目录容器节点**（`path` = 目录路径，`element`/`component`
 *              = 布局组件，带 `isLayout` 标记），并把「同目录的 index 页面」并入容器的
 *              index 子路由 —— 否则页面与容器会在同一 `path` 上撞成重复路由。
 *              更深层的页面无需处理：容器一旦入树，`buildRouteStructure` 会按 path 前缀
 *              自动把它们挂到容器之下。
 *
 *              两类目录不在本函数生成容器，交由后续处理：
 *              - pages 根布局（`dir === ''`）：转成 `isRoot` 根容器，接替 `__root__`；
 *              - 不占段的纯分组目录（整条目录链都是 `(name)`）：没有 path 前缀可供建树
 *                挂载，必须等建树完成后按布局链归拢，见 `wrapGroupLayouts`。
 *              没有任何布局时不改写输入，保证既有产物逐字节不变。
 */
export const applyLayouts = (
  routes: (RouteObject & { isRoot?: boolean })[],
  config: FrameworkConfig
): (RouteObject & { isRoot?: boolean })[] => {
  const layouts = new Map<string, RouteLayout>()
  for (const route of routes) {
    for (const layout of route.layoutChain ?? [])
      layouts.set(layout.dir, layout)
  }
  if (layouts.size === 0) return routes

  const componentKey = config.componentKey
  const indexKey = config.indexKey as string
  const indexValue = config.indexValue

  const containerByDir = new Map<string, RouteObject>()
  /** 容器 path → 布局目录，用于判定某条页面路由是否该并入容器 */
  const dirByPath = new Map<string, string>()
  for (const layout of layouts.values()) {
    // 不占段目录（纯分组 `(name)`）不在此织入：它们没有 path 前缀可供建树挂载，
    // 只能等建树完成后再按布局链归拢，见 wrapGroupLayouts
    if (layout.dir === '' || isPathlessLayoutDir(layout.dir)) continue

    const containerPath = toRoutePath(layout.dir)
    containerByDir.set(layout.dir, {
      path: containerPath,
      ...buildLayoutContainer(layout, config)
    })
    dirByPath.set(containerPath, layout.dir)
  }

  const result: (RouteObject & { isRoot?: boolean })[] = []
  for (const route of routes) {
    const dir = route.path === undefined ? undefined : dirByPath.get(route.path)
    if (dir === undefined || !route.layoutChain?.some(l => l.dir === dir)) {
      result.push(route)
      continue
    }

    // 同目录 index 页面并入容器的 index 子路由：路由身份字段（element/分组/布局/isRoot）
    // 不下推，其余配置（title、replacePath 等）原样保留
    const container = containerByDir.get(dir)!
    const {
      path: _path,
      [componentKey]: component,
      groupChain: _groupChain,
      layoutChain: _layoutChain,
      isRoot: _isRoot,
      ...pageRest
    } = route
    container.children!.push({
      [indexKey]: indexValue,
      [componentKey]: component,
      ...pageRest
    } as RouteObject)
  }

  result.push(...Array.from(containerByDir.values()))

  // pages 根布局 = 根容器，接替 `__root__`：isRoot 路由会被 handleRootRoute 提升为顶层，
  // 由此 home / 其他页面 / 404 全部落在布局之内（404 嵌进布局）
  const rootLayout = layouts.get('')
  if (rootLayout) {
    result.push({
      path: '/',
      isRoot: true,
      ...buildLayoutContainer(rootLayout, config)
    })
  }

  return result
}

// ============================================================================
// 归拢分组目录布局（建树之后）
// ============================================================================

/** 取该节点上最外层的「不占段布局」（`layoutChain` 由外到内，故取首个） */
const getGroupLayout = (route: RouteObject): RouteLayout | undefined =>
  (route.layoutChain ?? []).find(layout => isPathlessLayoutDir(layout.dir))

/** 树中是否还有需要归拢的不占段布局（含自身与全部后代） */
const hasPathlessLayout = (route: RouteObject): boolean =>
  Boolean(getGroupLayout(route)) ||
  Boolean(route.children?.some(hasPathlessLayout))

/**
 * 把节点从分组容器里「降一级」：path 变成相对段，并从布局链/分组链上摘掉这一层
 * @description 不占段容器自身不贡献 URL 段，其子节点的 path 必须写成**相对路径**
 *              （去掉前导斜杠），如 `/pricing` → `pricing`、`/order/list` → `order/list`。
 *              这里**不能**只取末段：`(marketing)/order/list` 在外层容器里需要的是
 *              `order/list`，取末段会丢一层、URL 变成 `/list`。
 */
const hoistIntoGroup = (
  route: RouteObject,
  layout: RouteLayout,
  groupNames: string[]
): RouteObject => {
  const { path, layoutChain, groupChain, ...rest } = route
  const nextLayoutChain = (layoutChain ?? []).filter(l => l.dir !== layout.dir)
  const nextGroupChain = (groupChain ?? []).slice(groupNames.length)
  return {
    ...rest,
    ...(path === undefined
      ? {}
      : { path: path.startsWith('/') ? path.slice(1) : path }),
    ...(nextLayoutChain.length ? { layoutChain: nextLayoutChain } : {}),
    ...(nextGroupChain.length ? { groupChain: nextGroupChain } : {})
  }
}

/**
 * 按兄弟层归拢分组目录布局
 * @description 分组段在 `createBaseRoutes` 阶段已被剥掉，分组目录因此**没有任何派生
 *              path** 可用于挂载子路由，只能在此（建树之后）按 `layoutChain` 把属于
 *              同一分组的节点收进一个**不占段容器**。同一目录共用一个容器（按首次
 *              出现顺序输出），成员 `path` 相对化后递归归拢 —— 嵌套分组由此自然形成
 *              容器套容器。没有分组布局的节点原样下探。
 */
const wrapGroupLevel = (
  routes: RouteObject[],
  config: FrameworkConfig
): RouteObject[] => {
  const containerByDir = new Map<string, RouteObject>()
  const membersByDir = new Map<string, RouteObject[]>()
  const result: RouteObject[] = []

  for (const route of routes) {
    const layout = getGroupLayout(route)
    if (!layout) {
      result.push(
        route.children?.some(hasPathlessLayout)
          ? { ...route, children: wrapGroupLevel(route.children, config) }
          : route
      )
      continue
    }

    const groupNames = extractGroupChain(layout.dir)
    const dir = layout.dir
    if (!containerByDir.has(dir)) {
      containerByDir.set(dir, {
        // React Router 用「没有 path 的 layout route」表达不占段容器，故不给；
        // vue-router 的 RouteRecordRaw 要求 path 必填，由 adapter 给空串
        ...(config.pathlessLayoutPath !== undefined
          ? { path: config.pathlessLayoutPath }
          : {}),
        ...buildLayoutContainer(layout, config),
        ...(groupNames.length ? { groupChain: groupNames } : {})
      })
      membersByDir.set(dir, [])
      result.push(containerByDir.get(dir)!)
    }

    membersByDir.get(dir)!.push(hoistIntoGroup(route, layout, groupNames))
  }

  for (const [dir, members] of membersByDir) {
    containerByDir.get(dir)!.children = wrapGroupLevel(members, config)
  }

  return result
}

/**
 * 断言顶层没有不占段容器（仅出现在 Vue）
 * @description vue-router 的 `RouteRecordRaw` 要求 path 必填，不占段容器只能写空串；
 *              但**顶层的空串会被 vue-router 归一化成 `/`，并且压过真正的首页路由** ——
 *              访问 `/` 命中的是「只有壳组件、没有默认子路由」的容器，直接白屏。
 *              而分组路径里只要出现过任何真实目录段，就不再属于不占段布局（见
 *              `isPathlessLayoutDir`），容器**必然**落在顶层、没有父路由可挂 ——
 *              因此 Vue 侧的「分组布局」无法表达，只能报错。React Router 的
 *              pathless layout 没有这个问题。
 */
const assertNoRootPathlessContainer = (
  routes: RouteObject[],
  config: FrameworkConfig
): void => {
  if (config.pathlessLayoutPath === undefined) return

  const offender = routes.find(
    route => route.path === config.pathlessLayoutPath
  )
  if (!offender) return

  const group = (offender.groupChain ?? []).map(name => `(${name})`).join('/')
  throw new Error(
    `A "__layout__" inside the route group "${group}" is not supported for Vue: ` +
      `vue-router requires a path on every record, and a pathless container resolves ` +
      `to "/" and shadows the home route. Since the group occupies no URL segment, ` +
      `there is no parent route to nest it under. Give this layout config an explicit ` +
      `path (it will then occupy a segment), or move the shell into a real directory ` +
      `(e.g. "user/__layout__.vue"). React projects are unaffected — pathless layout ` +
      `routes claim no URL there.`
  )
}

/**
 * 归拢分组目录（不占段）的 `__layout__` 容器
 * @description 整个管道（`applyLayouts` → 建树 → 格式化）之后执行：分组段已剥、树已成形，
 *              此时才能按 `layoutChain` 把分散的节点收进不占段容器。
 *              整棵树没有分组布局时**原样返回同一引用**，保证既有产物逐字节不变。
 */
export const wrapGroupLayouts = (
  routes: RouteObject[],
  config: FrameworkConfig
): RouteObject[] => {
  if (!routes.some(hasPathlessLayout)) return routes

  const wrapped = wrapGroupLevel(routes, config)
  assertNoRootPathlessContainer(wrapped, config)
  return wrapped
}

// ============================================================================
// 路由格式化总入口
// 树构建与 root/home/404 处理逻辑在 ./route-tree.ts
// ============================================================================

/**
 * 路由格式化总入口：root 路由检测 → 树结构构建 → children 清理 → 分组布局归拢
 * @description 根据是否含 isRoot 标记分流到 handleRootRoute 或 processRoutes。
 *              占段目录的布局在 `applyLayouts` 前置织入（有 path 可挂载）；不占段的
 *              分组目录布局没有 path，只能在建树/格式化之后再按布局链归拢
 *              （`wrapGroupLayouts`），故两条分支的产物都要过它一遍。
 */
export const formatRoutes = (
  routes: (RouteObject & { isRoot?: boolean })[],
  config: FrameworkConfig
): RouteObject[] => {
  // 在建树/分流之前先拦掉分组内的 404：isRoot 分支会把 notFoundPath 当成全局 404 路由
  // 挑走，一旦放行，报错会变成一条与真实原因无关的文案
  assertNoGroupedNotFound(routes, config)

  // 先把布局织成目录容器：根布局会引入 isRoot 路由，必须在下面的 isRoot 分流之前完成
  const withLayouts = applyLayouts(routes, config)

  if (withLayouts.some(r => r.isRoot))
    return wrapGroupLayouts(handleRootRoute(withLayouts, config), config)

  assertNoDuplicatePaths(withLayouts, config)

  return wrapGroupLayouts(processRoutes(withLayouts, config), config)
}
