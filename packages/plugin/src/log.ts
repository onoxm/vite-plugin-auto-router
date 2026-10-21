/**
 * 内置日志预设
 * @description 供 `preset` 配置项使用的日志入口：
 *
 *              ```ts
 *              onoAutoRouter({ preset: log.tree })
 *              ```
 *
 *              这两个值是**模式标记**，不是普通 preset 函数：createPlugin 在创建阶段
 *              识别它们，把输出交给 preset runner 的元信息指纹闸门 —— 打印内容
 *              （含插件名前缀 / 纯 JSON）与 `log: 'tree'` / `log: 'json'` 完全一致，
 *              但只在路由结构（元信息）变化时输出，纯组件内容编辑不会刷屏。
 *              旧的 `log` 选项保持「每次生成都打印」的原行为。
 */

/** 内置日志标记的取值 */
export type BuiltinLogKind = 'log-tree' | 'log-json'

/** 内置日志标记 */
export interface BuiltinLogPreset {
  readonly kind: BuiltinLogKind
}

const TREE: BuiltinLogPreset = Object.freeze({ kind: 'log-tree' })
const JSON_MODE: BuiltinLogPreset = Object.freeze({ kind: 'log-json' })

/** 内置日志预设入口 */
export const log: Readonly<{
  tree: BuiltinLogPreset
  json: BuiltinLogPreset
}> = Object.freeze({ tree: TREE, json: JSON_MODE })
