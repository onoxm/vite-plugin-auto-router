/**
 * Preset 契约类型出口
 * @description 仅供增强包与用户 `import type` 使用，**没有运行时产物**。
 *              通过 package.json 的 `./preset` 子路径暴露（`types` 条件）。
 */

export type {
  Preset,
  PresetContext,
  PresetFile,
  PresetOutput,
  RouteMeta,
  RouteRecord
} from './vite-plugin/preset'

export type {
  ParamsOf,
  RegistryField,
  RoutePatternMap
} from './vite-plugin/preset-types'
