/**
 * 确定性序列化与指纹
 * @description 用于判断两轮生成交给 preset 的输入是否等价 —— 输入未变时跳过 preset
 *              调用、避免无意义重写产物（进而触发 TS Server 重新检查 / Vite 模块失效）。
 *
 *              不能直接用 `JSON.stringify`：对象键顺序、`undefined` / 函数 / `BigInt`
 *              的丢弃或抛错、循环引用崩溃，都会让「语义相同」被误判成「发生变化」。
 *              本模块把上述情况都收敛成固定表示。
 */

import { createHash } from 'node:crypto'
import type { RouteRecord } from './route-manifest'

/** 循环引用的固定标记 */
const CIRCULAR = '"[Circular]"'

/**
 * 确定性序列化
 * @description 与 `JSON.stringify` 的差异：
 *              1. 对象键按字典序排序（配置字面量书写顺序变化不触发更新）
 *              2. 数组顺序**保留**（路由顺序、`params` 顺序有语义）
 *              3. `undefined` / `NaN` / `±Infinity` / `-0` / `BigInt` / `Symbol` /
 *                 `Function` / `Date` / `RegExp` / `Map` / `Set` 均有固定表示
 *              4. 循环引用输出固定标记，不抛错
 */
export const stableStringify = (input: unknown): string => {
  const seen = new Set<object>()

  const visit = (value: unknown): string => {
    if (value === null) return 'null'

    switch (typeof value) {
      case 'string':
        return JSON.stringify(value)
      case 'number':
        if (Number.isNaN(value)) return '"[NaN]"'
        if (value === Infinity) return '"[Infinity]"'
        if (value === -Infinity) return '"[-Infinity]"'
        // -0 与 0 在业务上通常等价，但保持可区分，避免掩盖真实变化
        return Object.is(value, -0) ? '"-0"' : String(value)
      case 'boolean':
        return value ? 'true' : 'false'
      case 'undefined':
        // 不能像 JSON.stringify 那样丢键，否则「值变成 undefined」无法被识别
        return '"[undefined]"'
      case 'bigint':
        return `"[bigint:${value.toString()}]"`
      case 'symbol':
        return `"[symbol:${value.description ?? ''}]"`
      case 'function':
        // 按源码比较：闭包重建但源码不变时指纹保持稳定
        return `"[function:${Function.prototype.toString.call(value)}]"`
    }

    const object = value as object

    // 祖先链上已出现 → 循环引用
    if (seen.has(object)) return CIRCULAR
    seen.add(object)

    try {
      if (Array.isArray(object)) {
        // Array.from 把稀疏数组的空洞当成 undefined，结果稳定
        return `[${Array.from(object, item => visit(item)).join(',')}]`
      }

      if (object instanceof Date) {
        return Number.isNaN(object.getTime())
          ? '"[date:invalid]"'
          : `"[date:${object.toISOString()}]"`
      }

      if (object instanceof RegExp) {
        return `"[regexp:${object.source}/${object.flags}]"`
      }

      if (object instanceof Map) {
        const entries = Array.from(
          object,
          ([key, val]) => `${visit(key)}:${visit(val)}`
        ).sort()
        return `"[map:{${entries.join(',')}}]"`
      }

      if (object instanceof Set) {
        const items = Array.from(object, item => visit(item)).sort()
        return `"[set:[${items.join(',')}]]"`
      }

      // URL、Decimal 等自带 toJSON 的对象交给它自己
      const toJSON = (object as { toJSON?: unknown }).toJSON
      if (typeof toJSON === 'function') {
        return visit(toJSON.call(object))
      }

      const record = object as Record<string, unknown>
      const keys = Object.keys(record).sort()
      return `{${keys
        .map(key => `${JSON.stringify(key)}:${visit(record[key])}`)
        .join(',')}}`
    } finally {
      // 只防循环，不防共享引用：同一对象出现在两个分支时各自序列化，结果仍然确定
      seen.delete(object)
    }
  }

  return visit(input)
}

/**
 * 路由元信息指纹
 * @description 只对 `routes` 取指纹：`meta` 是它的纯投影（`paths` / `patterns` /
 *              `names` 全部由 `routes` 派生），其余上下文字段在插件实例生命周期内固定。
 *              用 SHA-1 仅为压缩存储与日志可读，不是安全用途。
 */
export const fingerprintRoutes = (routes: RouteRecord[]): string =>
  createHash('sha1').update(stableStringify(routes)).digest('hex')
