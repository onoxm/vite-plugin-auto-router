import { describe, expect, it } from 'vitest'
import {
  fingerprintRoutes,
  stableStringify
} from '../../../plugin/src/core/stable-stringify'
import type { RouteRecord } from '../../../plugin/src/core/route-manifest'

const record = (overrides: Partial<RouteRecord> = {}): RouteRecord => ({
  path: '/a',
  name: '/a',
  params: [],
  config: {},
  ...overrides
})

describe('core/stable-stringify', () => {
  describe('对象与数组', () => {
    it('对象键顺序不影响结果', () => {
      expect(stableStringify({ b: 1, a: 2 })).toBe(
        stableStringify({ a: 2, b: 1 })
      )
    })

    it('嵌套对象的键同样排序', () => {
      expect(stableStringify({ a: { y: 1, x: 2 } })).toBe('{"a":{"x":2,"y":1}}')
    })

    it('数组顺序参与结果', () => {
      expect(stableStringify([1, 2])).not.toBe(stableStringify([2, 1]))
    })

    it('稀疏数组的空洞按 undefined 处理', () => {
      // eslint-disable-next-line no-sparse-arrays
      expect(stableStringify([, 1])).toBe(stableStringify([undefined, 1]))
    })
  })

  describe('特殊值', () => {
    it('区分 undefined 与缺少键', () => {
      expect(stableStringify({ a: undefined })).not.toBe(stableStringify({}))
    })

    it('区分 NaN / Infinity / -0', () => {
      expect(stableStringify(NaN)).toBe('"[NaN]"')
      expect(stableStringify(Infinity)).toBe('"[Infinity]"')
      expect(stableStringify(-Infinity)).toBe('"[-Infinity]"')
      expect(stableStringify(-0)).toBe('"-0"')
      expect(stableStringify(-0)).not.toBe(stableStringify(0))
    })

    it('BigInt 不抛错且可区分', () => {
      expect(stableStringify(1n)).toBe('"[bigint:1]"')
      expect(stableStringify(1n)).not.toBe(stableStringify(2n))
    })

    it('Symbol 按描述比较', () => {
      expect(stableStringify(Symbol('a'))).toBe('"[symbol:a]"')
    })

    it('函数按源码比较', () => {
      const first = () => 1
      const second = () => 1
      expect(stableStringify(first)).toBe(stableStringify(second))
      expect(stableStringify(first)).not.toBe(stableStringify(() => 2))
    })

    it('Date / RegExp 有固定表示', () => {
      expect(stableStringify(new Date('2026-01-02T03:04:05.000Z'))).toBe(
        '"[date:2026-01-02T03:04:05.000Z]"'
      )
      expect(stableStringify(new Date('invalid'))).toBe('"[date:invalid]"')
      expect(stableStringify(/a+/gi)).toBe('"[regexp:a+/gi]"')
    })

    it('Map / Set 忽略插入顺序', () => {
      expect(
        stableStringify(
          new Map([
            ['a', 1],
            ['b', 2]
          ])
        )
      ).toBe(
        stableStringify(
          new Map([
            ['b', 2],
            ['a', 1]
          ])
        )
      )
      expect(stableStringify(new Set(['a', 'b']))).toBe(
        stableStringify(new Set(['b', 'a']))
      )
    })

    it('优先使用对象自带的 toJSON', () => {
      expect(stableStringify(new URL('https://example.com/a'))).toBe(
        '"https://example.com/a"'
      )
    })
  })

  describe('引用', () => {
    it('循环引用输出固定标记而不抛错', () => {
      const value: Record<string, unknown> = { name: 'a' }
      value.self = value
      expect(stableStringify(value)).toBe('{"name":"a","self":"[Circular]"}')
    })

    it('非循环的共享引用各自序列化', () => {
      const shared = { x: 1 }
      expect(stableStringify({ a: shared, b: shared })).toBe(
        '{"a":{"x":1},"b":{"x":1}}'
      )
    })
  })

  describe('fingerprintRoutes', () => {
    it('输出 40 位十六进制', () => {
      expect(fingerprintRoutes([record()])).toMatch(/^[0-9a-f]{40}$/)
    })

    it('配置键顺序不同但语义相同时指纹一致', () => {
      const first = record({ config: { meta: { a: 1, b: 2 } } })
      const second = record({ config: { meta: { b: 2, a: 1 } } })
      expect(fingerprintRoutes([first])).toBe(fingerprintRoutes([second]))
    })

    it('路由顺序变化会改变指纹', () => {
      const first = record({ path: '/a', name: '/a' })
      const second = record({ path: '/b', name: '/b' })
      expect(fingerprintRoutes([first, second])).not.toBe(
        fingerprintRoutes([second, first])
      )
    })

    it('配置值变化会改变指纹', () => {
      expect(
        fingerprintRoutes([record({ config: { meta: { title: 'A' } } })])
      ).not.toBe(
        fingerprintRoutes([record({ config: { meta: { title: 'B' } } })])
      )
    })

    it('空列表也有稳定指纹', () => {
      expect(fingerprintRoutes([])).toBe(fingerprintRoutes([]))
    })
  })
})
