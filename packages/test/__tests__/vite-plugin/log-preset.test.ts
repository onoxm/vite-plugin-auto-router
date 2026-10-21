import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { log } from '../../../plugin/src/log'
import { createVitePlugin } from '../../../plugin/src/vite-plugin/createPlugin'

interface PluginHooks {
  configResolved: (this: unknown, config: unknown) => void
  buildStart: (this: unknown) => Promise<void>
  hotUpdate: (this: unknown, options: { file: string }) => void
}

/**
 * 内置日志预设 log.tree / log.json：
 * 1. 输出内容与旧 `log: 'tree'/'json'` 完全一致
 * 2. 只有路由结构（元信息）变化时才输出，纯组件内容编辑不打印
 * 3. HMR 增量重建同样受指纹闸门控制
 * 4. 旧 `log` 选项保持每次生成都打印
 * 5. 标记之间、标记与 `log` 选项之间冲突时报错
 */
describe('vite-plugin 内置日志预设', () => {
  let root: string
  let logSpy: ReturnType<typeof vi.spyOn>
  const pagesDir = path.join('src', 'pages')

  const plugin = (options: Record<string, unknown>): PluginHooks =>
    createVitePlugin('react')(options as never) as unknown as PluginHooks

  const start = (instance: PluginHooks): PluginHooks => {
    instance.configResolved.call({}, { root, command: 'serve' })
    return instance
  }

  const writePage = (name: string, content = 'export default () => null') => {
    const file = path.join(root, pagesDir, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content, 'utf8')
    return file
  }

  /** 所有 console.log 调用的文本形式 */
  const printed = (): string[] =>
    logSpy.mock.calls.map(call => call.map(String).join(' '))

  const previewCount = (): number =>
    printed().filter(line => line.includes('Routes preview')).length

  const jsonOutputs = (): unknown[] =>
    printed()
      .filter(line => line.trimStart().startsWith('{'))
      .flatMap(line => {
        try {
          return [JSON.parse(line)]
        } catch {
          return []
        }
      })

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-log-preset-'))
    // TS 项目：扫描器按 tsconfig 判断扩展名，否则 .tsx 页面会被当成 JS 项目
    fs.writeFileSync(path.join(root, 'tsconfig.json'), '{}', 'utf8')
    writePage('index.tsx')
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
    vi.restoreAllMocks()
  })

  it('tree 输出与旧 log: "tree" 一致', async () => {
    const legacy = start(plugin({ log: 'tree' }))
    await legacy.buildStart.call({})
    const legacyTree = printed().find(line => line.includes('Routes preview'))
    expect(legacyTree).toBeDefined()

    logSpy.mockClear()

    const instance = start(plugin({ preset: log.tree }))
    await instance.buildStart.call({})
    const presetTree = printed().find(line => line.includes('Routes preview'))

    expect(presetTree).toBe(legacyTree)
  })

  it('json 输出与旧 log: "json" 一致，且为纯 JSON', async () => {
    const legacy = start(plugin({ log: 'json' }))
    await legacy.buildStart.call({})
    const legacyJson = jsonOutputs()
    expect(legacyJson).toHaveLength(1)

    logSpy.mockClear()

    const instance = start(plugin({ preset: log.json }))
    await instance.buildStart.call({})

    // preset 模式下全局 logger 不进入 tree 模式，stdout 只应有 JSON 载荷
    expect(printed()).toHaveLength(1)
    expect(jsonOutputs()).toEqual(legacyJson)
  })

  it('结构未变化时重复生成只打印一次', async () => {
    const instance = start(plugin({ preset: log.tree }))
    await instance.buildStart.call({})
    await instance.buildStart.call({})

    expect(previewCount()).toBe(1)
  })

  it('纯组件内容编辑不打印', async () => {
    const instance = start(plugin({ preset: log.tree }))
    await instance.buildStart.call({})

    writePage('index.tsx', 'export default () => <div>changed</div>')
    await instance.buildStart.call({})

    expect(previewCount()).toBe(1)
  })

  it('新增 / 重命名页面后重新打印', async () => {
    const instance = start(plugin({ preset: log.tree }))
    await instance.buildStart.call({})
    expect(previewCount()).toBe(1)

    writePage('about.tsx')
    await instance.buildStart.call({})
    expect(previewCount()).toBe(2)

    fs.renameSync(
      path.join(root, pagesDir, 'about.tsx'),
      path.join(root, pagesDir, 'contact.tsx')
    )
    await instance.buildStart.call({})
    expect(previewCount()).toBe(3)
  })

  it('HMR 内容编辑不打印，结构变化才打印', async () => {
    const instance = start(plugin({ preset: log.tree }))
    await instance.buildStart.call({})
    expect(previewCount()).toBe(1)

    const edited = writePage(
      'index.tsx',
      'export default () => <div>changed</div>'
    )
    instance.hotUpdate.call({}, { file: edited })
    await new Promise(resolve => setTimeout(resolve, 400))
    expect(previewCount()).toBe(1)

    const added = writePage('about.tsx')
    instance.hotUpdate.call({}, { file: added })
    await vi.waitFor(() => expect(previewCount()).toBe(2), { timeout: 2000 })
  })

  it('旧 log 选项保持每次生成都打印', async () => {
    const instance = start(plugin({ log: 'tree' }))
    await instance.buildStart.call({})

    writePage('index.tsx', 'export default () => <div>changed</div>')
    await instance.buildStart.call({})

    expect(previewCount()).toBe(2)
  })

  it('只有日志标记时不写任何 preset 产物', async () => {
    const instance = start(plugin({ preset: log.tree }))
    await instance.buildStart.call({})

    expect(fs.existsSync(path.join(root, '.onoxm'))).toBe(false)
  })

  describe('冲突配置', () => {
    it('log.tree 与 log.json 不能同时使用', () => {
      expect(() => plugin({ preset: [log.tree, log.json] })).toThrow(
        /Conflicting log presets/
      )
    })

    it('重复标记报错', () => {
      expect(() => plugin({ preset: [log.tree, log.tree] })).toThrow(
        /Duplicate log preset/
      )
    })

    it('与旧 log 选项冲突时报错', () => {
      expect(() => plugin({ log: 'tree', preset: log.tree })).toThrow(
        /Duplicate log configuration/
      )
    })

    it('非法 preset 条目报错', () => {
      expect(() => plugin({ preset: [123] })).toThrow(/Invalid preset/)
    })
  })
})
