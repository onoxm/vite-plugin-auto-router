import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactAdapter } from '../../../plugin/src/core/framework-adapters'
import type { GenerateRoutesOutput } from '../../../plugin/src/core/generator'
import {
  createPresetRunner,
  type PresetRunnerOptions
} from '../../../plugin/src/vite-plugin/preset-runner'
import type { Preset } from '../../../plugin/src/vite-plugin/preset'

const output = (
  routes: GenerateRoutesOutput['routes'] = [{ path: '/', element: 'Home' }]
): GenerateRoutesOutput => ({
  code: '',
  routes,
  config: reactAdapter,
  cachedRoutes: new Map([
    ['Home', { path: 'src/pages/index.tsx', componentName: 'Home' }],
    ['Detail', { path: 'src/pages/detail.tsx', componentName: 'Detail' }]
  ]),
  cachedConfigImports: new Map(),
  cachedConfigs: new Map()
})

describe('vite-plugin/preset-runner', () => {
  let projectRoot: string
  let options: PresetRunnerOptions

  beforeEach(() => {
    projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-preset-runner-'))
    options = {
      presets: [],
      framework: 'react',
      projectRoot,
      pagesDir: 'src/pages',
      routesFile: 'virtual:onoxm-auto-router/react',
      routesPath: path.resolve(projectRoot, 'src/routes.ts'),
      injectTypes: true
    }
  })

  afterEach(() => {
    fs.rmSync(projectRoot, { recursive: true, force: true })
  })

  const read = (relative: string): string =>
    fs.readFileSync(path.resolve(projectRoot, relative), 'utf8')

  it('首次运行写出文件，路由元信息未变化时跳过', async () => {
    const preset = vi.fn<Preset>(() => ({
      files: [{ path: '.onoxm/routes.json', content: '{"a":1}' }]
    }))
    const runner = createPresetRunner({ ...options, presets: [preset] })

    const first = await runner.run(output())
    expect(first.ran).toBe(true)
    expect(read('.onoxm/routes.json')).toBe('{"a":1}')

    const second = await runner.run(output())
    expect(second.ran).toBe(false)
    expect(second.fingerprint).toBe(first.fingerprint)
    expect(preset).toHaveBeenCalledTimes(1)
  })

  it('路由元信息变化后重新执行', async () => {
    const preset = vi.fn<Preset>(() => ({ files: [] }))
    const runner = createPresetRunner({ ...options, presets: preset })
    await runner.run(output())

    await runner.run(
      output([
        { path: '/', element: 'Home' },
        { path: '/detail', element: 'Detail' }
      ])
    )
    expect(preset).toHaveBeenCalledTimes(2)
  })

  it('内容未变化时不重写文件（mtime 保持不变）', async () => {
    const target = path.resolve(projectRoot, '.onoxm/routes.json')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, '{"a":1}', 'utf8')

    const past = new Date('2020-01-01T00:00:00.000Z')
    fs.utimesSync(target, past, past)
    const before = fs.statSync(target).mtimeMs

    const runner = createPresetRunner({
      ...options,
      presets: () => ({
        files: [{ path: '.onoxm/routes.json', content: '{"a":1}' }]
      })
    })
    await runner.run(output())

    expect(fs.statSync(target).mtimeMs).toBe(before)
  })

  it('多个 preset 按顺序执行，重复输出路径报错', async () => {
    const order: string[] = []
    const first: Preset = () => {
      order.push('first')
      return { files: [{ path: '.onoxm/a.json', content: 'a' }] }
    }
    const second: Preset = () => {
      order.push('second')
      return { files: [{ path: path.join('.onoxm', 'a.json'), content: 'b' }] }
    }

    const runner = createPresetRunner({ ...options, presets: [first, second] })
    await expect(runner.run(output())).rejects.toThrow(
      /Duplicate preset output path/
    )
    expect(order).toEqual(['first', 'second'])
    expect(fs.existsSync(path.resolve(projectRoot, '.onoxm/a.json'))).toBe(
      false
    )
  })

  it('输出路径逃出项目根时报错', async () => {
    const runner = createPresetRunner({
      ...options,
      presets: () => ({ files: [{ path: '../escape.json', content: 'x' }] })
    })
    await expect(runner.run(output())).rejects.toThrow(
      /outside the project root/
    )
  })

  it('preset 抛错时不前移指纹，下一轮重试', async () => {
    let attempts = 0
    const preset: Preset = () => {
      attempts += 1
      if (attempts === 1) throw new Error('boom')
      return { files: [] }
    }
    const runner = createPresetRunner({ ...options, presets: [preset] })

    await expect(runner.run(output())).rejects.toThrow('boom')
    const retried = await runner.run(output())
    expect(retried.ran).toBe(true)
    expect(attempts).toBe(2)
  })

  describe('references 注入', () => {
    const preset = (): Preset => ({
      files: [{ path: '.onoxm/routes.d.ts', content: 'export {}' }],
      references: ['.onoxm/routes.d.ts']
    })

    it('注入到已有的 src/vite-env.d.ts，路径按 env 文件目录换算', async () => {
      const envFile = path.resolve(projectRoot, 'src/vite-env.d.ts')
      fs.mkdirSync(path.dirname(envFile), { recursive: true })
      fs.writeFileSync(
        envFile,
        '/// <reference types="vite/client" />\n',
        'utf8'
      )

      const runner = createPresetRunner({ ...options, presets: preset })
      await runner.run(output())

      expect(read('src/vite-env.d.ts')).toBe(
        '/// <reference types="vite/client" />' +
          '\n\n/// <reference path="../.onoxm/routes.d.ts" />\n'
      )
    })

    it('幂等：重复执行不会重复注入', async () => {
      const envFile = path.resolve(projectRoot, 'src/vite-env.d.ts')
      fs.mkdirSync(path.dirname(envFile), { recursive: true })
      fs.writeFileSync(
        envFile,
        '/// <reference types="vite/client" />\n',
        'utf8'
      )

      const runner = createPresetRunner({ ...options, presets: preset })
      await runner.run(output())
      const afterFirst = read('src/vite-env.d.ts')

      // 路由变化触发第二轮
      await runner.run(
        output([
          { path: '/', element: 'Home' },
          { path: '/detail', element: 'Detail' }
        ])
      )
      expect(read('src/vite-env.d.ts')).toBe(afterFirst)
    })

    it('env 文件不存在时在 src/ 下创建', async () => {
      const runner = createPresetRunner({ ...options, presets: preset })
      await runner.run(output())

      expect(read('src/vite-env.d.ts')).toBe(
        '/// <reference path="../.onoxm/routes.d.ts" />\n'
      )
    })

    it('injectTypes: false 时只写 files，不碰 env 文件', async () => {
      const runner = createPresetRunner({
        ...options,
        injectTypes: false,
        presets: preset
      })
      await runner.run(output())

      expect(read('.onoxm/routes.d.ts')).toBe('export {}')
      expect(
        fs.existsSync(path.resolve(projectRoot, 'src/vite-env.d.ts'))
      ).toBe(false)
    })
  })
})
