import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createVitePlugin } from '../../../plugin/src/vite-plugin/createPlugin'
import type { Preset } from '../../../plugin/src/vite-plugin/preset'

interface PluginHooks {
  configResolved: (this: unknown, config: unknown) => void
  buildStart: (this: unknown) => Promise<void>
  hotUpdate: (this: unknown, options: { file: string }) => void
}

/**
 * preset 接入生成链路：
 * 1. 首次 buildStart 执行 preset，并写出文件
 * 2. 路由元信息未变化时（重复 buildStart / 纯组件内容编辑）不重复执行
 * 3. 新增页面后重新执行
 * 4. HMR 增量重建同样会走 preset（不能只在 buildStart 上生效）
 */
describe('vite-plugin preset 接入', () => {
  let root: string

  const pagesDir = path.join('src', 'pages')

  const plugin = (preset: Preset): PluginHooks => {
    const instance = createVitePlugin('react')({ preset })
    return instance as unknown as PluginHooks
  }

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

  const outputFile = () => path.join(root, '.onoxm', 'routes.json')

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-preset-integration-'))
    // TS 项目：扫描器按 tsconfig 判断扩展名，否则 .tsx 页面会被当成 JS 项目
    fs.writeFileSync(path.join(root, 'tsconfig.json'), '{}', 'utf8')
    writePage('index.tsx')
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('首次生成后写出路由清单，重复启动不重复执行', async () => {
    const preset = vi.fn<Preset>(({ routes }) => ({
      files: [
        {
          path: '.onoxm/routes.json',
          content: JSON.stringify(routes.map(route => route.path))
        }
      ]
    }))
    const instance = start(plugin(preset))

    await instance.buildStart.call({})
    expect(preset).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fs.readFileSync(outputFile(), 'utf8'))).toEqual(['/'])

    await instance.buildStart.call({})
    expect(preset).toHaveBeenCalledTimes(1)
  })

  it('纯组件内容编辑不触发 preset（路由元信息未变）', async () => {
    const preset = vi.fn<Preset>(() => ({ files: [] }))
    const instance = start(plugin(preset))
    await instance.buildStart.call({})

    writePage('index.tsx', 'export default () => <div>changed</div>')
    await instance.buildStart.call({})

    expect(preset).toHaveBeenCalledTimes(1)
  })

  it('新增页面后重新执行', async () => {
    const preset = vi.fn<Preset>(() => ({ files: [] }))
    const instance = start(plugin(preset))
    await instance.buildStart.call({})

    writePage('about.tsx')
    await instance.buildStart.call({})

    expect(preset).toHaveBeenCalledTimes(2)
  })

  it('HMR 增量重建同样执行 preset', async () => {
    const preset = vi.fn<Preset>(() => ({ files: [] }))
    const instance = start(plugin(preset))
    await instance.buildStart.call({})
    expect(preset).toHaveBeenCalledTimes(1)

    const added = writePage('about.tsx')
    instance.hotUpdate.call({}, { file: added })

    // 防抖 + 异步生成：用 waitFor 等待回调真正落地
    await vi.waitFor(() => expect(preset).toHaveBeenCalledTimes(2), {
      timeout: 2000
    })
  })

  it('preset 抛错时 dev 只记日志，不影响虚拟模块加载', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const instance = start(
      plugin(() => {
        throw new Error('preset boom')
      })
    )

    await expect(instance.buildStart.call({})).resolves.toBeUndefined()
    expect(
      errorSpy.mock.calls.map(call => call.map(String).join(' ')).join('\n')
    ).toContain('preset boom')
  })

  it('preset 抛错时 build 让构建失败', async () => {
    const instance = createVitePlugin('react')({
      preset: () => {
        throw new Error('preset boom')
      }
    }) as unknown as PluginHooks
    instance.configResolved.call({}, { root, command: 'build' })

    await expect(instance.buildStart.call({})).rejects.toThrow('preset boom')
  })

  it('preset 为空数组时等价于不传', async () => {
    const instance = createVitePlugin('react')({
      preset: []
    }) as unknown as PluginHooks
    instance.configResolved.call({}, { root, command: 'serve' })

    await expect(instance.buildStart.call({})).resolves.toBeUndefined()
    expect(fs.existsSync(path.join(root, '.onoxm'))).toBe(false)
  })
})
