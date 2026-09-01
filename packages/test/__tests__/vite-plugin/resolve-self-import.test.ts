/**
 * 虚拟模块自引用解析测试
 * @description plugin-react 的 Fast Refresh 会向包含 react import 的模块注入对自身的
 *              import（__vite_react_currentExports）。虚拟模块在磁盘上没有对应文件，
 *              resolveId 必须接住这种自引用，否则 import-analysis 解析时报
 *              "Failed to resolve import ... Does the file exist?"。
 *              触发条件：lazy: true 时生成代码含 `import { lazy, Suspense } from 'react'`，
 *              plugin-react 才会将虚拟模块识别为 React 模块并注入自引用。
 */

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import { createVitePlugin } from '../../../plugin/src/vite-plugin'

function toPosix(p: string): string {
  return p.replace(/\\/g, '/')
}

describe('虚拟模块自引用解析（plugin-react Fast Refresh 注入）', () => {
  let tmpDir: string

  afterEach(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  function setupPlugin(): any {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-resolve-'))
    fs.writeFileSync(path.join(tmpDir, 'tsconfig.json'), '{}')
    fs.mkdirSync(path.join(tmpDir, 'src/pages'), { recursive: true })
    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/index.tsx'),
      `export default function Home() { return null }\n`
    )
    const plugin: any = createVitePlugin('react')({})
    plugin.configResolved({ root: tmpDir })
    return plugin
  }

  function selfPath(): string {
    return toPosix(path.join(tmpDir, 'src/router/autoRouter.tsx'))
  }

  it('虚拟 id 解析为路由文件路径', () => {
    const plugin = setupPlugin()
    expect(plugin.resolveId('virtual:onoxm-auto-router/react')).toBe(selfPath())
  })

  it('自引用（模块自身绝对路径）被 resolveId 接住', () => {
    const plugin = setupPlugin()
    expect(plugin.resolveId(selfPath())).toBe(selfPath())
  })

  it('带 ?t= 查询串的自引用解析时保留查询串', () => {
    const plugin = setupPlugin()
    expect(plugin.resolveId(`${selfPath()}?t=123`)).toBe(`${selfPath()}?t=123`)
  })

  it('反斜杠形式的自引用也能解析', () => {
    const plugin = setupPlugin()
    const winPath = path.join(tmpDir, 'src/router/autoRouter.tsx')
    expect(plugin.resolveId(winPath)).toBe(selfPath())
  })

  it('与路由文件无关的 id 不被解析', () => {
    const plugin = setupPlugin()
    expect(
      plugin.resolveId(toPosix(path.join(tmpDir, 'src/main.tsx')))
    ).toBeUndefined()
    expect(plugin.resolveId('/src/pages/index.tsx')).toBeUndefined()
  })

  it('buildStart 前 load 返回占位代码（含查询串形式）', () => {
    const plugin = setupPlugin()
    expect(plugin.load(selfPath())).toBe('// routes not ready yet')
    expect(plugin.load(`${selfPath()}?t=123`)).toBe('// routes not ready yet')
  })

  it('buildStart 后 load 返回生成的路由代码（含查询串形式）', async () => {
    const plugin = setupPlugin()
    await plugin.buildStart()
    const code = plugin.load(selfPath())
    expect(code).toContain('routes')
    expect(plugin.load(`${selfPath()}?t=123`)).toBe(code)
  })
})
