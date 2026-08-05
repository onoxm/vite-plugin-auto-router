/**
 * LRU 缓存：基于 Map + 时间戳的最久未访问淘汰策略
 * @description 统一替代 routes-cache / files / template-formatter 中重复的
 *              "满时 O(n) 扫描最小 timestamp 淘汰"逻辑。
 *              命中 get 时自动刷新访问时间；set 时若已满且 key 不存在，
 *              先淘汰最久未访问条目再写入。
 */
interface LruEntry<V> {
  value: V
  timestamp: number
}

export class LruMap<K, V> {
  private readonly store = new Map<K, LruEntry<V>>()
  private readonly maxSize: number

  constructor(maxSize: number) {
    if (maxSize <= 0) {
      throw new Error('LruMap maxSize must be greater than 0')
    }
    this.maxSize = maxSize
  }

  /** 读取并刷新访问时间；未命中返回 undefined */
  get(key: K): V | undefined {
    const entry = this.store.get(key)
    if (entry === undefined) return undefined
    entry.timestamp = Date.now()
    return entry.value
  }

  has(key: K): boolean {
    return this.store.has(key)
  }

  /** 写入条目；已满且为新 key 时先淘汰最久未访问条目 */
  set(key: K, value: V): void {
    if (this.store.size >= this.maxSize && !this.store.has(key)) {
      let oldestKey: K | undefined
      let oldestTime = Infinity
      for (const [k, entry] of this.store) {
        if (entry.timestamp < oldestTime) {
          oldestTime = entry.timestamp
          oldestKey = k
        }
      }
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey)
      }
    }
    this.store.set(key, { value, timestamp: Date.now() })
  }

  delete(key: K): boolean {
    return this.store.delete(key)
  }

  clear(): void {
    this.store.clear()
  }

  get size(): number {
    return this.store.size
  }
}
