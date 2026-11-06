import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createVitePlugin } from '../../../plugin/src/vite-plugin/createPlugin'

/**
 * 启动阶段的两个契约：
 * 1. 生成失败在 build 下必须让构建失败（否则产物里只剩占位注释，而构建报成功）
 * 2. 类型注入可被 injectTypes 关掉（否则用户受版本控制的文件会被无条件改写）
 */
describe('vite-plugin 启动阶段', () => {
  let root: string

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-auto-router-build-'))
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  /**
   * vite 8 把 hook 声明成 `ObjectHook<T>`（函数与 `{ handler }` 的联合），
   * 测试里要按函数调用就得先收窄成可调用形态
   */
  interface PluginHooks {
    configResolved: (this: unknown, config: unknown) => void
    buildStart: (this: unknown) => Promise<void>
  }

  /** 用最小 ResolvedConfig 驱动 configResolved —— 内部只用到 root 与 command */
  const startPlugin = (
    command: 'build' | 'serve',
    options?: Record<string, unknown>
  ): PluginHooks => {
    const plugin = createVitePlugin('react')(options) as unknown as PluginHooks
    plugin.configResolved.call({}, { root, command })
    return plugin
  }

  const runBuildStart = (plugin: PluginHooks): Promise<void> =>
    plugin.buildStart.call({})

  const viteEnvFile = () => path.join(root, 'src', 'vite-env.d.ts')
  const rootViteEnvFile = () => path.join(root, 'vite-env.d.ts')

  describe('生成失败的处理', () => {
    it('build 命令下：生成失败让构建失败，不再「产出空路由却报成功」', async () => {
      // 不创建 src/pages，生成必然失败
      const plugin = startPlugin('build')

      await expect(runBuildStart(plugin)).rejects.toThrow(
        /Pages directory not found/
      )
    })

    it('serve 命令下：生成失败只记日志，不阻塞 dev server', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const plugin = startPlugin('serve')

      await expect(runBuildStart(plugin)).resolves.toBeUndefined()

      const messages = errorSpy.mock.calls
        .map(call => String(call[0]))
        .join('\n')
      errorSpy.mockRestore()
      expect(messages).toContain('Failed to generate routes')
    })
  })

  describe('类型注入开关', () => {
    it('默认注入：有 src/ 时创建 src/vite-env.d.ts', () => {
      fs.writeFileSync(path.join(root, 'tsconfig.json'), '{}', 'utf-8')
      fs.mkdirSync(path.join(root, 'src'), { recursive: true })

      startPlugin('serve')

      expect(fs.existsSync(viteEnvFile())).toBe(true)
    })

    it('默认注入：无 src/ 时创建根目录 vite-env.d.ts', () => {
      fs.writeFileSync(path.join(root, 'tsconfig.json'), '{}', 'utf-8')

      startPlugin('serve')

      expect(fs.existsSync(rootViteEnvFile())).toBe(true)
      expect(fs.existsSync(path.join(root, 'src'))).toBe(false)
    })

    it('injectTypes: false 时不碰用户源码树', () => {
      fs.writeFileSync(path.join(root, 'tsconfig.json'), '{}', 'utf-8')

      startPlugin('serve', { injectTypes: false })

      expect(fs.existsSync(viteEnvFile())).toBe(false)
    })

    it('自动探测：pagesDir 附近的 env 文件优先于 src/', () => {
      fs.writeFileSync(path.join(root, 'tsconfig.json'), '{}', 'utf-8')
      const rendererDir = path.join(root, 'src', 'renderer')
      fs.mkdirSync(rendererDir, { recursive: true })
      const rendererEnv = path.join(rendererDir, 'vite-env.d.ts')
      fs.writeFileSync(rendererEnv, '', 'utf-8')

      startPlugin('serve', { pagesDir: '/src/renderer/pages' })

      expect(fs.existsSync(viteEnvFile())).toBe(false)
      expect(fs.readFileSync(rendererEnv, 'utf-8')).toContain(
        '/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />'
      )
    })

    it('显式 typesDir 优先于自动探测', () => {
      fs.writeFileSync(path.join(root, 'tsconfig.json'), '{}', 'utf-8')
      fs.mkdirSync(path.join(root, 'src'), { recursive: true })
      fs.writeFileSync(viteEnvFile(), '/// src env\n', 'utf-8')

      startPlugin('serve', { pagesDir: '/src/pages', typesDir: '/src/types' })

      expect(fs.readFileSync(viteEnvFile(), 'utf-8')).toBe('/// src env\n')
      expect(
        fs.existsSync(path.join(root, 'src', 'types', 'vite-env.d.ts'))
      ).toBe(true)
    })

    it('typesDir 越出项目根时启动即报错', () => {
      fs.writeFileSync(path.join(root, 'tsconfig.json'), '{}', 'utf-8')

      expect(() => startPlugin('serve', { typesDir: '../outside' })).toThrow(
        /"typesDir" option must stay inside the project root/
      )
    })
  })
})
