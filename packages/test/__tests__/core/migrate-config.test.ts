import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { generateRoutes } from '../../../plugin/src/core/generator'
import {
  createVitePlugin,
  resolveMigrateConfig
} from '../../../plugin/src/vite-plugin/createPlugin'
import type { MigrateConfigSetting } from '../../../plugin/src/core/migrate-config'
import {
  reactAdapter,
  vueAdapter
} from '../../../plugin/src/core/framework-adapters'

function makeProject(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(__dirname, '../.tmp-migrate-config-'))
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative)
    fs.mkdirSync(path.dirname(absolute), { recursive: true })
    fs.writeFileSync(absolute, content)
  }
  return root
}

interface GenerateOptions {
  framework?: 'react' | 'vue'
  migrate: MigrateConfigSetting
  keepRoot?: boolean
  routeConfigName?: string | null
}

async function generate(
  projectRoot: string,
  {
    framework = 'react',
    migrate,
    keepRoot = false,
    routeConfigName = 'routeConfig'
  }: GenerateOptions
): Promise<string> {
  let code = ''
  await generateRoutes({
    routesPath: path.join(
      projectRoot,
      framework === 'react'
        ? 'src/router/autoRouter.tsx'
        : 'src/router/autoRouter.ts'
    ),
    lazy: false,
    isTs: true,
    keepHome: false,
    keepRoot,
    config: framework === 'react' ? reactAdapter : vueAdapter,
    configPattern: '**/*.config.{ts,js}',
    resolvedPagesDir: path.join(projectRoot, 'src/pages'),
    projectRoot,
    routeConfigName,
    migrateConfig: migrate,
    onCodeGenerated: generated => {
      code = generated
    }
  })
  return code
}

const read = (root: string, relative: string): string =>
  fs.readFileSync(path.join(root, relative), 'utf-8')

const exists = (root: string, relative: string): boolean =>
  fs.existsSync(path.join(root, relative))

const inlined = (root: string, relative: string): boolean =>
  read(root, relative).includes('export const routeConfig')

describe('迁移 CLI --dry-run', () => {
  it('只在迁移开启时把 --dry-run 升级为预览模式', () => {
    expect(
      resolveMigrateConfig(true, ['node', 'vite', 'build', '--dry-run'])
    ).toBe('dry-run')
    expect(resolveMigrateConfig(true, ['node', 'vite', 'build'])).toBe(true)
    expect(resolveMigrateConfig(false, ['--dry-run'])).toBe(false)
    expect(resolveMigrateConfig(undefined, ['--dry-run'])).toBe(false)
    expect(resolveMigrateConfig('dry-run', [])).toBe('dry-run')
  })

  it('对象形态保留独立 configPattern，并叠加 CLI --dry-run', () => {
    expect(
      resolveMigrateConfig({ configPattern: '**/*.meta.{ts}' }, [])
    ).toEqual({ configPattern: '**/*.meta.{ts}' })
    expect(
      resolveMigrateConfig({ configPattern: '**/*.meta.{ts}' }, [
        'node',
        'vite',
        'build',
        '--dry-run'
      ])
    ).toEqual({ configPattern: '**/*.meta.{ts}', dryRun: true })
    expect(
      resolveMigrateConfig({ configPattern: '**/*.meta.ts', dryRun: false }, [
        '--dry-run'
      ])
    ).toEqual({ configPattern: '**/*.meta.ts', dryRun: true })
  })
})

describe('配置迁移 — React', () => {
  it('把配置文件搬进页面并删除旧文件，生成结果与迁移前一致', async () => {
    const files: Record<string, string> = {
      'src/pages/about.tsx': `import { getTitle } from './meta'\n\nexport default function About() {\n  return <div>{getTitle()}</div>\n}\n`,
      'src/pages/about.config.ts': `import { getTitle } from './meta'\n\nexport default {\n  path: '/about-us',\n  name: 'about',\n  loader: () => getTitle()\n}\n`,
      'src/pages/meta.ts': `export const getTitle = () => 'About'\n`,
      'src/router/autoRouter.tsx': ''
    }
    const baseline = makeProject(files)
    const migrated = makeProject(files)

    try {
      const before = await generate(baseline, { migrate: false })
      const after = await generate(migrated, { migrate: true })

      expect(after).toBe(before)
      expect(after).toContain('path: "/about-us"')
      expect(after).toMatch(/from '[^']*meta'/)

      expect(exists(migrated, 'src/pages/about.config.ts')).toBe(false)
      const page = read(migrated, 'src/pages/about.tsx')
      expect(page).toContain('export const routeConfig = {')
      expect(page).toContain(`import { getTitle } from './meta'`)
      // 页面原有 import 不会重复复制
      expect(page.match(/from '\.\/meta'/g)).toHaveLength(1)
    } finally {
      fs.rmSync(baseline, { recursive: true, force: true })
      fs.rmSync(migrated, { recursive: true, force: true })
    }
  })

  it('对象形态可以迁移主 configPattern 之外的配置文件', async () => {
    const files: Record<string, string> = {
      'src/pages/about.tsx': `export default function About() {\n  return null\n}\n`,
      'src/pages/about.meta.ts': `export default {\n  path: '/about-us',\n  name: 'about'\n}\n`,
      'src/router/autoRouter.tsx': ''
    }
    const migrated = makeProject(files)

    try {
      const code = await generate(migrated, {
        migrate: { configPattern: '**/*.meta.{ts}' }
      })

      expect(code).toContain('path: "/about-us"')
      expect(exists(migrated, 'src/pages/about.meta.ts')).toBe(false)
      expect(read(migrated, 'src/pages/about.tsx')).toContain(
        'export const routeConfig = {'
      )
    } finally {
      fs.rmSync(migrated, { recursive: true, force: true })
    }
  })

  it('defineConfig 迁移为 RouteConfig 类型导出', async () => {
    const files: Record<string, string> = {
      'src/pages/about.tsx': `export default function About() {\n  return null\n}\n`,
      'src/pages/about.config.ts': `import { defineConfig } from 'virtual:onoxm-auto-router/react'\n\nexport default defineConfig({\n  path: '/about-us',\n  name: 'about'\n})\n`,
      'src/router/autoRouter.tsx': ''
    }
    const baseline = makeProject(files)
    const migrated = makeProject(files)

    try {
      const before = await generate(baseline, { migrate: false })
      const after = await generate(migrated, { migrate: true })

      expect(after).toBe(before)
      expect(exists(migrated, 'src/pages/about.config.ts')).toBe(false)
      const page = read(migrated, 'src/pages/about.tsx')
      expect(page).toContain(
        `import type { RouteConfig } from 'virtual:onoxm-auto-router/react'`
      )
      expect(page).toContain('export const routeConfig: RouteConfig = {')
      expect(page).not.toContain('defineConfig')
    } finally {
      fs.rmSync(baseline, { recursive: true, force: true })
      fs.rmSync(migrated, { recursive: true, force: true })
    }
  })

  it('支持具名导出的配置文件写法', async () => {
    const files: Record<string, string> = {
      'src/pages/about.tsx': `export default function About() {\n  return null\n}\n`,
      'src/pages/about.config.ts': `import { defineConfig } from 'virtual:onoxm-auto-router/react'\n\nexport const routeConfig = defineConfig({ path: '/named' })\n`,
      'src/router/autoRouter.tsx': ''
    }
    const baseline = makeProject(files)
    const migrated = makeProject(files)

    try {
      const before = await generate(baseline, { migrate: false })
      const after = await generate(migrated, { migrate: true })

      // 未迁移时具名写法也能作为配置生效
      expect(before).toContain('path: "/named"')
      expect(after).toBe(before)
      expect(exists(migrated, 'src/pages/about.config.ts')).toBe(false)
      const page = read(migrated, 'src/pages/about.tsx')
      expect(page).toContain('export const routeConfig: RouteConfig = {')
    } finally {
      fs.rmSync(baseline, { recursive: true, force: true })
      fs.rmSync(migrated, { recursive: true, force: true })
    }
  })

  it('输出迁移进度', async () => {
    const writeSpy = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true)
    const root = makeProject({
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `export default { path: '/about-us' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true })
      const output = writeSpy.mock.calls.map(call => String(call[0])).join('')
      expect(output).toContain('Migrated 1 config file(s) to inline')
      expect(output).toContain('[1/1]')
      expect(output).toContain(
        'src/pages/about.config.ts -> src/pages/about.tsx'
      )
    } finally {
      writeSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('defineConfig 与别的导入同一条语句时也能移除', async () => {
    const root = makeProject({
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `import { defineConfig, helper } from 'virtual:onoxm-auto-router/react'\n\nexport default defineConfig({ path: '/about-us', loader: () => helper() })\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true })
      const page = read(root, 'src/pages/about.tsx')
      expect(page).not.toContain('defineConfig')
      expect(page).toContain(
        `import { helper } from 'virtual:onoxm-auto-router/react'`
      )
      expect(page).toContain(
        `import type { RouteConfig } from 'virtual:onoxm-auto-router/react'`
      )
      expect(page).toContain('export const routeConfig: RouteConfig = {')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('dry-run 只输出计划，不写页面也不删除配置文件', async () => {
    const writeSpy = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true)
    const root = makeProject({
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `export default { path: '/about-us' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const code = await generate(root, { migrate: 'dry-run' })

      expect(exists(root, 'src/pages/about.config.ts')).toBe(true)
      expect(read(root, 'src/pages/about.tsx')).not.toContain('routeConfig')
      // 配置文件仍然参与路由生成
      expect(code).toContain('path: "/about-us"')

      const output = writeSpy.mock.calls.map(call => String(call[0])).join('')
      expect(output).toContain('[dry-run] Migrated 1 config file(s)')
      expect(output).toContain('[1/1]')
      expect(output).toContain('no files were written or deleted')
    } finally {
      writeSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('重复执行保持幂等：只保留一个 routeConfig，生成结果不变', async () => {
    const root = makeProject({
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `export default { path: '/about-us' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const first = await generate(root, { migrate: true })
      const second = await generate(root, { migrate: true })

      expect(second).toBe(first)
      const page = read(root, 'src/pages/about.tsx')
      expect(page.match(/export const routeConfig/g)).toHaveLength(1)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('迁移成功的配置文件不再输出独立配置提示', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = makeProject({
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `export default { path: '/about-us' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true })
      expect(
        warnSpy.mock.calls.some(call =>
          String(call[0]).includes('standalone page config file')
        )
      ).toBe(false)
    } finally {
      warnSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('布局配置同样迁移，并把旧布局名重命名为 +layout', async () => {
    const root = makeProject({
      'src/pages/__layout__.tsx': `export default function Layout({ children }: { children?: unknown }) {\n  return children\n}\n`,
      'src/pages/__layout__.config.ts': `export default { path: '/' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true })
      expect(exists(root, 'src/pages/__layout__.tsx')).toBe(false)
      expect(exists(root, 'src/pages/__layout__.config.ts')).toBe(false)
      expect(exists(root, 'src/pages/+layout.tsx')).toBe(true)
      expect(exists(root, 'src/pages/+layout.config.ts')).toBe(false)
      expect(read(root, 'src/pages/+layout.tsx')).toContain(
        'export const routeConfig'
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('dry-run 只预览布局改名，不落盘', async () => {
    const root = makeProject({
      'src/pages/__layout__.tsx': `export default function Layout({ children }: { children?: unknown }) {\n  return children\n}\n`,
      'src/pages/__layout__.config.ts': `export default { path: '/' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: 'dry-run' })
      expect(exists(root, 'src/pages/__layout__.tsx')).toBe(true)
      expect(exists(root, 'src/pages/__layout__.config.ts')).toBe(true)
      expect(exists(root, 'src/pages/+layout.tsx')).toBe(false)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('旧布局名目标已存在时报错，避免同目录两个布局', async () => {
    const root = makeProject({
      'src/pages/__layout__.tsx': `export default function Legacy() { return null }\n`,
      'src/pages/+layout.tsx': `export default function Current() { return null }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await expect(generate(root, { migrate: true })).rejects.toThrow(
        /both files exist/
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('根 __root__ 重命名为 +layout 并迁移其配置', async () => {
    const root = makeProject({
      'src/pages/__root__.tsx': `export default function Root({ children }: { children?: unknown }) {\n  return children\n}\n`,
      'src/pages/__root__.config.ts': `export default { path: '/' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true })
      expect(exists(root, 'src/pages/__root__.tsx')).toBe(false)
      expect(exists(root, 'src/pages/__root__.config.ts')).toBe(false)
      expect(read(root, 'src/pages/+layout.tsx')).toContain(
        'export const routeConfig'
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('keepRoot: true 时保留 __root__，不重命名', async () => {
    const root = makeProject({
      'src/pages/__root__.tsx': `export default function Root() { return null }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true, keepRoot: true })
      expect(exists(root, 'src/pages/__root__.tsx')).toBe(true)
      expect(exists(root, 'src/pages/+layout.tsx')).toBe(false)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('只重命名 pages 根目录的 __root__，子目录同名页面不动', async () => {
    const root = makeProject({
      'src/pages/__root__.tsx': `export default function Root({ children }: { children?: unknown }) {\n  return children\n}\n`,
      'src/pages/foo/__root__.tsx': `export default function FooRoot() { return null }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true })
      expect(exists(root, 'src/pages/+layout.tsx')).toBe(true)
      expect(exists(root, 'src/pages/foo/__root__.tsx')).toBe(true)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('__root__ 目标 +layout 已存在时报错', async () => {
    const root = makeProject({
      'src/pages/__root__.tsx': `export default function Legacy() { return null }\n`,
      'src/pages/+layout.tsx': `export default function Current() { return null }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await expect(generate(root, { migrate: true })).rejects.toThrow(
        /both files exist/
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('引用本文件顶层定义时跳过并告警，保留配置文件', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = makeProject({
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `const base = { path: '/x' }\nexport default { ...base }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true })

      expect(exists(root, 'src/pages/about.config.ts')).toBe(true)
      expect(read(root, 'src/pages/about.tsx')).not.toContain('routeConfig')
      expect(
        warnSpy.mock.calls.some(call =>
          String(call[0]).includes('declares top-level definitions')
        )
      ).toBe(true)
    } finally {
      warnSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('import 名与页面冲突时跳过并告警', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = makeProject({
      'src/pages/about.tsx': `import { helper } from './other'\n\nexport default function About() {\n  return helper()\n}\n`,
      'src/pages/about.config.ts': `import { helper } from './meta'\n\nexport default { loader: () => helper() }\n`,
      'src/pages/meta.ts': `export const helper = () => 'meta'\n`,
      'src/pages/other.ts': `export const helper = () => 'other'\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true })

      expect(exists(root, 'src/pages/about.config.ts')).toBe(true)
      expect(read(root, 'src/pages/about.tsx')).not.toContain('routeConfig')
      expect(
        warnSpy.mock.calls.some(call =>
          String(call[0]).includes(
            'the import name "helper" is already used by the page'
          )
        )
      ).toBe(true)
    } finally {
      warnSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('默认导出形状不支持时跳过', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = makeProject({
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `import { cfg } from './shared'\n\nexport default cfg\n`,
      'src/pages/shared.ts': `export const cfg = { path: '/x' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true })
      expect(exists(root, 'src/pages/about.config.ts')).toBe(true)
      expect(
        warnSpy.mock.calls.some(call =>
          String(call[0]).includes('not an object literal')
        )
      ).toBe(true)
    } finally {
      warnSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('单独使用 migrateConfig（不开启 routeConfig）', () => {
  it('创建插件不报错，布尔 / dry-run / 对象形态都可用', () => {
    expect(() =>
      createVitePlugin('react')({ migrateConfig: true })
    ).not.toThrow()
    expect(() =>
      createVitePlugin('vue')({ migrateConfig: 'dry-run' })
    ).not.toThrow()
    expect(() =>
      createVitePlugin('react')({
        migrateConfig: { configPattern: '**/*.meta.ts' }
      })
    ).not.toThrow()
  })

  it('只重命名布局，独立配置保持原样且仍参与生成', async () => {
    const root = makeProject({
      'src/pages/__layout__.tsx': `export default function Layout({ children }: { children?: unknown }) {\n  return children\n}\n`,
      'src/pages/__layout__.config.ts': `export default { path: '/' }\n`,
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `export default { path: '/about-us', name: 'about' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const code = await generate(root, {
        migrate: true,
        routeConfigName: null
      })

      // 布局组件与配对配置一起改名
      expect(exists(root, 'src/pages/__layout__.tsx')).toBe(false)
      expect(exists(root, 'src/pages/__layout__.config.ts')).toBe(false)
      expect(exists(root, 'src/pages/+layout.tsx')).toBe(true)
      expect(exists(root, 'src/pages/+layout.config.ts')).toBe(true)
      // 只改名，不内联
      expect(inlined(root, 'src/pages/+layout.tsx')).toBe(false)

      // 普通页面的独立配置既不内联也不删除，仍按独立配置生成
      expect(exists(root, 'src/pages/about.config.ts')).toBe(true)
      expect(inlined(root, 'src/pages/about.tsx')).toBe(false)
      expect(code).toContain('path: "/about-us"')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('根 __root__ 同样只改名，不内联配对配置', async () => {
    const root = makeProject({
      'src/pages/__root__.tsx': `export default function Root({ children }: { children?: unknown }) {\n  return children\n}\n`,
      'src/pages/__root__.config.ts': `export default { path: '/' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true, routeConfigName: null })

      expect(exists(root, 'src/pages/__root__.tsx')).toBe(false)
      expect(exists(root, 'src/pages/__root__.config.ts')).toBe(false)
      expect(exists(root, 'src/pages/+layout.tsx')).toBe(true)
      expect(exists(root, 'src/pages/+layout.config.ts')).toBe(true)
      expect(inlined(root, 'src/pages/+layout.tsx')).toBe(false)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('dry-run 只预览改名，不迁移独立配置', async () => {
    const writeSpy = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true)
    const root = makeProject({
      'src/pages/__layout__.tsx': `export default function Layout({ children }: { children?: unknown }) {\n  return children\n}\n`,
      'src/pages/__layout__.config.ts': `export default { path: '/' }\n`,
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `export default { path: '/about-us' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const code = await generate(root, {
        migrate: 'dry-run',
        routeConfigName: null
      })

      // 布局不落盘
      expect(exists(root, 'src/pages/__layout__.tsx')).toBe(true)
      expect(exists(root, 'src/pages/__layout__.config.ts')).toBe(true)
      expect(exists(root, 'src/pages/+layout.tsx')).toBe(false)
      // 独立配置既不内联也不删除，仍参与生成
      expect(exists(root, 'src/pages/about.config.ts')).toBe(true)
      expect(inlined(root, 'src/pages/about.tsx')).toBe(false)
      expect(code).toContain('path: "/about-us"')

      const output = writeSpy.mock.calls.map(call => String(call[0])).join('')
      expect(output).toContain('Would rename')
      expect(output).toContain('no files were renamed')
      // 没有开启 routeConfig，不应出现配置内联的迁移记录
      expect(output).not.toContain('Migrated')
    } finally {
      writeSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('独立配置提示改为建议开启 routeConfig', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = makeProject({
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `export default { path: '/about-us' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await generate(root, { migrate: true, routeConfigName: null })
      const output = warnSpy.mock.calls.map(call => String(call[0])).join('')
      expect(output).toContain('standalone page config file')
      expect(output).toContain('enable "routeConfig"')
    } finally {
      warnSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('配置迁移 — Vue', () => {
  it('普通 <script> 页面：import 与导出写进同一个块', async () => {
    const root = makeProject({
      'src/pages/about.vue': `<template>\n  <div>{{ title }}</div>\n</template>\n\n<script lang="ts">\nimport { ref } from 'vue'\n\nconst title = ref('about')\n</script>\n`,
      'src/pages/about.config.ts': `import { getTitle } from './meta'\n\nexport default { path: '/vue-about', loader: () => getTitle() }\n`,
      'src/pages/meta.ts': `export const getTitle = () => 'About'\n`,
      'src/router/autoRouter.ts': ''
    })

    try {
      const code = await generate(root, { framework: 'vue', migrate: true })

      expect(code).toContain('path: "/vue-about"')
      expect(exists(root, 'src/pages/about.config.ts')).toBe(false)
      const page = read(root, 'src/pages/about.vue')
      expect(page).toContain(`import { getTitle } from './meta'`)
      expect(page).toContain('export const routeConfig = {')
      // 仍然只有原来的一个 script 块
      expect(page.match(/<script/g)).toHaveLength(1)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('只有 <script setup> 时新建普通 <script> 块并保留 setup', async () => {
    const root = makeProject({
      'src/pages/about.vue': `<template>\n  <div>{{ title }}</div>\n</template>\n\n<script setup lang="ts">\nconst title = 'about'\n</script>\n`,
      'src/pages/about.config.ts': `import { getTitle } from './meta'\n\nexport default { path: '/vue-about', loader: () => getTitle() }\n`,
      'src/pages/meta.ts': `export const getTitle = () => 'About'\n`,
      'src/router/autoRouter.ts': ''
    })

    try {
      const code = await generate(root, { framework: 'vue', migrate: true })

      expect(code).toContain('path: "/vue-about"')
      expect(exists(root, 'src/pages/about.config.ts')).toBe(false)
      const page = read(root, 'src/pages/about.vue')
      expect(page).toContain('<script lang="ts">')
      expect(page).toContain(`import { getTitle } from './meta'`)
      expect(page).toContain('export const routeConfig = {')
      expect(page).toContain('<script setup lang="ts">')
      expect(page.match(/<script/g)).toHaveLength(2)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('defineConfig 在 Vue 页面里写成 RouteConfig 类型导出', async () => {
    const root = makeProject({
      'src/pages/about.vue': `<template>\n  <div>about</div>\n</template>\n\n<script setup lang="ts">\nconst title = 'about'\n</script>\n`,
      'src/pages/about.config.ts': `import { defineConfig } from 'virtual:onoxm-auto-router/vue'\n\nexport default defineConfig({ path: '/vue-about' })\n`,
      'src/router/autoRouter.ts': ''
    })

    try {
      const code = await generate(root, { framework: 'vue', migrate: true })

      expect(code).toContain('path: "/vue-about"')
      expect(exists(root, 'src/pages/about.config.ts')).toBe(false)
      const page = read(root, 'src/pages/about.vue')
      expect(page).toContain(
        `import type { RouteConfig } from 'virtual:onoxm-auto-router/vue'`
      )
      expect(page).toContain('export const routeConfig: RouteConfig = {')
      expect(page).not.toContain('defineConfig')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('setup 已导入同名绑定时跳过，避免重复声明', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = makeProject({
      'src/pages/about.vue': `<template>\n  <div>{{ getTitle() }}</div>\n</template>\n\n<script setup lang="ts">\nimport { getTitle } from './meta'\n</script>\n`,
      'src/pages/about.config.ts': `import { getTitle } from './meta'\n\nexport default { loader: () => getTitle() }\n`,
      'src/pages/meta.ts': `export const getTitle = () => 'About'\n`,
      'src/router/autoRouter.ts': ''
    })

    try {
      await generate(root, { framework: 'vue', migrate: true })
      expect(exists(root, 'src/pages/about.config.ts')).toBe(true)
      expect(
        warnSpy.mock.calls.some(call =>
          String(call[0]).includes(
            'already imported by the <script setup> block'
          )
        )
      ).toBe(true)
    } finally {
      warnSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
