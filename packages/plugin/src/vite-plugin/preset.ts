/**
 * Preset 契约（仅类型，无运行时）
 * @description 主包与增强包（preset-react / preset-vue）之间唯一的共享面：
 *              主包负责把「最终路由元信息」交给 preset，preset 只描述要写什么文件，
 *              写盘与 reference 注入统一由主包完成。
 *
 *              该契约通过 `./preset` 类型专属子路径对外暴露（无 JS 产物），
 *              增强包只需 `import type` 这些类型，不引入任何运行时依赖。
 *              数据面（`RouteRecord` / `RouteMeta`）由 `core/route-manifest` 负责
 *              收集与派生，此处只做对外转发，避免契约文件与核心实现各持一份定义。
 */

import type { RouteMeta, RouteRecord } from '../core/route-manifest'

export type { RouteMeta, RouteRecord } from '../core/route-manifest'

/** preset 要写的单个文件 */
export interface PresetFile {
  /** 相对 `projectRoot` 的输出路径；不得跳出项目根 */
  path: string
  /** 文件内容（整体覆盖，不追加） */
  content: string
}

/** preset 的返回值 */
export interface PresetOutput {
  /** 待写文件；主包统一写盘，内容未变化时跳过写入 */
  files?: PresetFile[]
  /**
   * 需要追加进 `vite-env.d.ts` 的 reference 路径（相对项目根，**不含**
   * `/// <reference path="..." />` 语法，由主包拼装）
   */
  references?: string[]
}

/** preset 回调的入参 */
export interface PresetContext {
  framework: 'react' | 'vue'
  /** Vite resolvedConfig.root */
  projectRoot: string
  /** 页面目录（相对 `projectRoot`） */
  pagesDir: string
  /**
   * 类型生成件的推荐目录（相对 `projectRoot`，项目根为空串）
   * @description 取插件选项 `typesDir`（显式配置优先）；未配置时取
   *              `vite-env.d.ts` 所在目录 —— 该目录必然在 `tsconfig.include`
   *              内，写在这里的 `.d.ts` 不需要额外的 path 引用就会被 TS 看到。
   */
  typesDir: string
  /** 虚拟路由模块 id（如 `virtual:onoxm-auto-router/react`） */
  routesFile: string
  /**
   * 扁平路由列表，顺序与路由树前序遍历一致
   * @description 需要树形结构时可用 `parentPath` 自行重建。
   */
  routes: RouteRecord[]
  /** 由 `routes` 派生的类型元信息 */
  meta: RouteMeta
}

/**
 * preset 回调
 * @description 约定为纯函数：同一份入参必须产出同一份结果，主包据此在路由元信息
 *              未变化时跳过调用。
 */
export type Preset = (
  context: PresetContext
) => PresetOutput | void | Promise<PresetOutput | void>
