/**
 * 路由生成流程的共享契约类型
 * @description 这些类型被扫描、路径处理、建树、模板等多个阶段共同引用。
 *              集中到这里后，`route-paths` 等底层模块无需再从 `scanner` /
 *              `routes-builder` 反向 import，类型依赖保持单向。
 */

/** 页面 / 布局配置文件中允许出现的公共字段 */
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

/** 已扫描组件的路由缓存条目 */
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

/** 配置文件中的 import 绑定 */
export interface ConfigImport {
  name: string
  source: string
  kind: 'default' | 'named' | 'namespace'
  exported?: string
}

/** 框架差异配置（React / Vue 的构建参数） */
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
