import { afterEach, describe, expect, it, vi } from 'vitest'
import { LruMap } from '../../../plugin/src/utils/lru-map'

describe('utils/lru-map', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  describe('基本读写', () => {
    it('未命中返回 undefined', () => {
      const map = new LruMap<string, number>(2)
      expect(map.get('missing')).toBeUndefined()
      expect(map.has('missing')).toBe(false)
    })

    it('set 后可 get 到，size 随之增长', () => {
      const map = new LruMap<string, number>(2)
      map.set('a', 1)
      expect(map.get('a')).toBe(1)
      expect(map.size).toBe(1)
    })

    it('delete / clear 生效', () => {
      const map = new LruMap<string, number>(3)
      map.set('a', 1)
      map.set('b', 2)
      expect(map.delete('a')).toBe(true)
      expect(map.delete('a')).toBe(false)
      expect(map.size).toBe(1)
      map.clear()
      expect(map.size).toBe(0)
    })

    it('maxSize <= 0 抛错', () => {
      expect(() => new LruMap<string, number>(0)).toThrow()
      expect(() => new LruMap<string, number>(-1)).toThrow()
    })

    it('值为 undefined 时仍算命中（has 为 true）', () => {
      const map = new LruMap<string, undefined>(2)
      map.set('a', undefined)
      expect(map.has('a')).toBe(true)
      expect(map.size).toBe(1)
    })
  })

  describe('LRU 淘汰', () => {
    it('超过上限时淘汰最久未使用者', () => {
      const map = new LruMap<string, number>(2)
      map.set('a', 1)
      map.set('b', 2)
      map.set('c', 3)

      expect(map.has('a')).toBe(false)
      expect(map.has('b')).toBe(true)
      expect(map.has('c')).toBe(true)
      expect(map.size).toBe(2)
    })

    it('get 命中会把条目提升为最近使用', () => {
      const map = new LruMap<string, number>(2)
      map.set('a', 1)
      map.set('b', 2)
      map.get('a') // a 变成最近使用
      map.set('c', 3)

      expect(map.has('a')).toBe(true)
      expect(map.has('b')).toBe(false)
    })

    it('set 已存在的 key 不增加 size，并刷新其位置', () => {
      const map = new LruMap<string, number>(2)
      map.set('a', 1)
      map.set('b', 2)
      map.set('a', 10) // 刷新 a 的位置并覆盖值
      map.set('c', 3)

      expect(map.size).toBe(2)
      expect(map.get('a')).toBe(10)
      expect(map.has('b')).toBe(false)
    })

    it('size 始终不超过上限', () => {
      const map = new LruMap<number, number>(5)
      for (let i = 0; i < 100; i++) map.set(i, i)
      expect(map.size).toBe(5)
    })

    it('同一毫秒内的写入 + 读取也按最近使用淘汰，不退化为 FIFO', () => {
      // 冻结时钟：确保「命中刷新」与「新写入」落在同一毫秒内。
      // 旧实现按 Date.now() 时间戳淘汰，此时 a 与 b 时间戳相同，
      // 全量扫描会挑到迭代序最靠前的 a（刚被访问过），即退化为 FIFO。
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))

      const map = new LruMap<string, number>(2)
      map.set('a', 1)
      map.set('b', 2)
      map.get('a') // 最近使用 = a
      map.set('c', 3) // 应淘汰 b

      expect(map.has('a')).toBe(true)
      expect(map.has('b')).toBe(false)
    })
  })
})
