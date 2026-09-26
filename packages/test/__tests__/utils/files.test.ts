import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearFileCache, globMulti } from '../../../plugin/src/utils/files'

const relPaths = (root: string, files: string[]): string[] =>
  files.map(file => path.relative(root, file).split(path.sep).join('/'))

/**
 * globMulti 的两条对外契约：
 * 1. 返回顺序必须由排序决定，而不是由 readdir 的返回顺序决定
 *    （组件名唯一化后缀 `_1` 的归属依赖处理顺序，跨机器漂移会产生无意义产物差异）
 * 2. 因目录名被静默跳过的目录要提示出来（否则「页面凭空消失」只能靠读源码发现）
 */
describe('utils/files globMulti', () => {
  let root: string

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-auto-router-glob-'))
    clearFileCache()
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
    clearFileCache()
  })

  const write = (rel: string, content = '') => {
    const full = path.join(root, rel)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, content, 'utf-8')
  }

  const scan = (rel = 'pages') =>
    globMulti(path.join(root, rel), { components: ['vue'] })

  describe('结果排序不由 readdir 决定', () => {
    it('readdir 返回逆序时结果仍为升序', async () => {
      write('pages/a.vue')
      write('pages/b.vue')
      write('pages/c.vue')

      const originalReaddir = fs.promises.readdir
      const spy = vi.spyOn(fs.promises, 'readdir').mockImplementation((async (
        ...args: unknown[]
      ) => {
        const entries = await (
          originalReaddir as unknown as (...a: unknown[]) => Promise<unknown[]>
        )(...args)
        return entries.slice().reverse()
      }) as never)

      try {
        const { components } = await scan()
        expect(relPaths(root, components)).toEqual([
          'pages/a.vue',
          'pages/b.vue',
          'pages/c.vue'
        ])
      } finally {
        spy.mockRestore()
      }
    })

    it('创建顺序不同的两套目录树，结果完全一致', async () => {
      const names = ['a.vue', 'b.vue', 'c.vue']
      for (const name of names) write(`pages/${name}`)
      const first = await scan()

      fs.rmSync(path.join(root, 'pages'), { recursive: true, force: true })
      for (const name of [...names].reverse()) write(`pages/${name}`)
      const second = await scan()

      expect(first.components).toEqual(second.components)
      expect(relPaths(root, first.components)).toEqual([
        'pages/a.vue',
        'pages/b.vue',
        'pages/c.vue'
      ])
    })
  })

  describe('被忽略目录的提示', () => {
    it('内容无关名字（test / build）被跳过时给出提示', async () => {
      write('pages/about/index.vue')
      write('pages/test/index.vue')
      write('pages/build/index.vue')

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { components } = await scan()
      const messages = warnSpy.mock.calls
        .map(call => String(call[0]))
        .join('\n')
      warnSpy.mockRestore()

      // 行为不变：三个目录里只有 about 被扫到
      expect(relPaths(root, components)).toEqual(['pages/about/index.vue'])
      // 但「被跳过」这件事必须被说出来
      expect(messages).toContain('pages/test')
      expect(messages).toContain('pages/build')
    })

    it('node_modules 与点前缀目录不提示（跳过它们没有歧义）', async () => {
      write('pages/about/index.vue')
      write('pages/node_modules/index.vue')
      write('pages/.cache/index.vue')

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      await scan()
      warnSpy.mockRestore()

      expect(warnSpy).not.toHaveBeenCalled()
    })

    it('同一目录只提示一次，HMR 反复重建不会刷屏', async () => {
      write('pages/test/index.vue')

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      await scan()
      const afterFirst = warnSpy.mock.calls.length
      await scan()
      const afterSecond = warnSpy.mock.calls.length
      warnSpy.mockRestore()

      expect(afterFirst).toBe(1)
      expect(afterSecond).toBe(1)
    })
  })
})
