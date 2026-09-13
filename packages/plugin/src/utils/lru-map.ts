/**
 * LRU 缓存：基于 Map 插入序的最久未使用淘汰策略
 * @description 统一替代 routes-cache / files / template-formatter 中重复的
 *              "满时 O(n) 扫描最小 timestamp 淘汰"逻辑。
 *              Map 的迭代顺序即插入顺序，把「最近使用」定义为「移到尾部」：
 *              命中 get 时 delete + set 将条目移到尾部；set 满且为新 key 时
 *              删除头部（最久未使用）条目——淘汰为 O(1)，且不依赖时钟。
 *
 *              早期实现用 `Date.now()` 时间戳标记访问时间、满时全量扫描找最小值，
 *              有两处问题：淘汰是 O(n)；同一毫秒内写入的条目时间戳相同，
 *              淘汰顺序取决于 Map 迭代顺序而非真实访问先后（不确定）。
 */

export class LruMap<K, V> {
  private readonly store = new Map<K, V>()
  private readonly maxSize: number

  constructor(maxSize: number) {
    if (maxSize <= 0) {
      throw new Error('LruMap maxSize must be greater than 0')
    }
    this.maxSize = maxSize
  }

  /** 读取并移动到「最近使用」位置；未命中返回 undefined */
  get(key: K): V | undefined {
    if (!this.store.has(key)) return undefined
    const value = this.store.get(key) as V
    // 重新插入以移到 Map 尾部（最新）
    this.store.delete(key)
    this.store.set(key, value)
    return value
  }

  has(key: K): boolean {
    return this.store.has(key)
  }

  /** 写入条目（视为最近使用）；已满且为新 key 时先淘汰最久未使用条目 */
  set(key: K, value: V): void {
    if (this.store.has(key)) {
      // 已存在：删除后重插，保证它位于末尾（最近使用）
      this.store.delete(key)
    } else if (this.store.size >= this.maxSize) {
      // Map 头部即最久未使用
      const oldestKey = this.store.keys().next().value
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey)
      }
    }
    this.store.set(key, value)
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
