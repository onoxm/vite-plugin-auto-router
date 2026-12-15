import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ensureVirtualModuleTypes,
  resolveEnvFile,
  resolveTypesDir
} from '../../../plugin/src/vite-plugin/ensure-virtual-types'

const TYPES_REFERENCE =
  '/// <reference types="@onoxm/vite-plugin-auto-router/virtual" />'

describe('ensureVirtualModuleTypes', () => {
  let projectRoot: string

  beforeEach(() => {
    projectRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), 'ono-auto-router-virtual-types-')
    )
  })

  afterEach(() => {
    fs.rmSync(projectRoot, { recursive: true, force: true })
  })

  const srcViteEnv = () => path.join(projectRoot, 'src', 'vite-env.d.ts')
  const rootViteEnv = () => path.join(projectRoot, 'vite-env.d.ts')
  const envFile = () =>
    fs.existsSync(srcViteEnv()) ? srcViteEnv() : rootViteEnv()
  const read = (file: string) => fs.readFileSync(file, 'utf-8')

  it('creates src/vite-env.d.ts when src/ exists', () => {
    fs.mkdirSync(path.join(projectRoot, 'src'), { recursive: true })

    ensureVirtualModuleTypes(projectRoot)

    expect(read(srcViteEnv())).toBe(`${TYPES_REFERENCE}\n`)
    // 未使用 preset 时不产生任何额外文件
    expect(
      fs.existsSync(path.join(projectRoot, 'onoxm-auto-router.d.ts'))
    ).toBe(false)
  })

  it('creates root vite-env.d.ts when src/ does not exist', () => {
    ensureVirtualModuleTypes(projectRoot)

    expect(read(rootViteEnv())).toBe(`${TYPES_REFERENCE}\n`)
    expect(fs.existsSync(path.join(projectRoot, 'src'))).toBe(false)
  })

  it('prepends the types reference to existing env content', () => {
    const existing = '/// <reference types="vite/client" />\n'
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(srcViteEnv(), existing, 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    expect(read(srcViteEnv())).toBe(`${TYPES_REFERENCE}\n${existing}`)
  })

  it('writes the types reference before existing declarations', () => {
    const existing =
      '/// <reference types="vite/client" />\n\ndeclare module \'virtual:uno.css\'\n'
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(srcViteEnv(), existing, 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    // 三斜线指令前面不能有语句，否则会被 TS 当成普通注释
    expect(read(srcViteEnv())).toBe(`${TYPES_REFERENCE}\n${existing}`)
  })

  it('moves an already present reference to the head when it sits after a statement', () => {
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(
      srcViteEnv(),
      `/// <reference types="vite/client" />\n\ndeclare module 'virtual:uno.css'\n\n${TYPES_REFERENCE}\n`,
      'utf-8'
    )

    ensureVirtualModuleTypes(projectRoot)

    expect(read(srcViteEnv())).toBe(
      `${TYPES_REFERENCE}\n/// <reference types="vite/client" />\n\ndeclare module 'virtual:uno.css'\n\n`
    )
  })

  it('is idempotent', () => {
    ensureVirtualModuleTypes(projectRoot)
    const first = read(envFile())

    ensureVirtualModuleTypes(projectRoot)

    expect(read(envFile())).toBe(first)
  })

  it('falls back to root vite-env.d.ts when src/ has none', () => {
    fs.writeFileSync(rootViteEnv(), '/// root env\n', 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    expect(fs.existsSync(srcViteEnv())).toBe(false)
    expect(read(rootViteEnv())).toBe(`${TYPES_REFERENCE}\n/// root env\n`)
  })

  it('prefers src/vite-env.d.ts over root when both exist', () => {
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(srcViteEnv(), '/// src env\n', 'utf-8')
    fs.writeFileSync(rootViteEnv(), '/// root env\n', 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    expect(read(srcViteEnv())).toBe(`${TYPES_REFERENCE}\n/// src env\n`)
    expect(read(rootViteEnv())).toBe('/// root env\n')
  })
})

describe('resolveTypesDir', () => {
  let projectRoot: string

  beforeEach(() => {
    projectRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), 'ono-auto-router-types-dir-')
    )
  })

  afterEach(() => {
    fs.rmSync(projectRoot, { recursive: true, force: true })
  })

  const writeFile = (relative: string, content: string) => {
    const file = path.resolve(projectRoot, relative)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content, 'utf-8')
    return file
  }

  it('returns src when src/ exists but no env file', () => {
    fs.mkdirSync(path.join(projectRoot, 'src'), { recursive: true })

    expect(resolveTypesDir(projectRoot)).toBe('src')
  })

  it('returns the project root when src/ does not exist', () => {
    expect(resolveTypesDir(projectRoot)).toBe('')
  })

  it('returns an empty string when the env file lives at the root', () => {
    fs.writeFileSync(path.join(projectRoot, 'vite-env.d.ts'), '', 'utf-8')

    expect(resolveTypesDir(projectRoot)).toBe('')
  })

  it('resolves the same env file it injects into', () => {
    fs.writeFileSync(path.join(projectRoot, 'vite-env.d.ts'), '', 'utf-8')

    expect(resolveEnvFile(projectRoot)).toBe(
      path.join(projectRoot, 'vite-env.d.ts')
    )
  })

  it('从 pagesDir 向上查找最近的 vite-env.d.ts，优先于 src/', () => {
    const rendererEnv = writeFile(
      'src/renderer/vite-env.d.ts',
      '/// renderer\n'
    )
    const srcEnv = writeFile('src/vite-env.d.ts', '/// src\n')

    // 只有 renderer 那份被改写，src/ 那份保持原样
    ensureVirtualModuleTypes(projectRoot, { pagesDir: 'src/renderer/pages' })

    expect(fs.readFileSync(rendererEnv, 'utf-8')).toBe(
      `${TYPES_REFERENCE}\n/// renderer\n`
    )
    expect(fs.readFileSync(srcEnv, 'utf-8')).toBe('/// src\n')
    expect(
      resolveTypesDir(projectRoot, { pagesDir: 'src/renderer/pages' })
    ).toBe('src/renderer')
  })

  it('pagesDir 附近已有 env 文件时不再凭空创建 src/vite-env.d.ts', () => {
    writeFile('src/renderer/vite-env.d.ts', '')

    ensureVirtualModuleTypes(projectRoot, { pagesDir: '/src/renderer/pages' })

    expect(fs.existsSync(path.join(projectRoot, 'src/vite-env.d.ts'))).toBe(
      false
    )
  })

  it('显式 typesDir 优先于自动探测', () => {
    const srcEnv = writeFile('src/vite-env.d.ts', '/// src\n')

    ensureVirtualModuleTypes(projectRoot, {
      pagesDir: 'src/pages',
      typesDir: 'src/types'
    })

    expect(
      fs.readFileSync(
        path.resolve(projectRoot, 'src/types/vite-env.d.ts'),
        'utf-8'
      )
    ).toBe(`${TYPES_REFERENCE}\n`)
    expect(fs.readFileSync(srcEnv, 'utf-8')).toBe('/// src\n')
    expect(resolveTypesDir(projectRoot, { typesDir: 'src/types' })).toBe(
      'src/types'
    )
  })

  it('typesDir 接受前导 / 尾部斜杠并归一化', () => {
    expect(resolveTypesDir(projectRoot, { typesDir: '/src/types/' })).toBe(
      'src/types'
    )
    expect(resolveTypesDir(projectRoot, { typesDir: './src/types' })).toBe(
      'src/types'
    )
  })

  it('typesDir 为空串或 . 时落在项目根', () => {
    expect(resolveTypesDir(projectRoot, { typesDir: '' })).toBe('')
    expect(resolveTypesDir(projectRoot, { typesDir: '.' })).toBe('')
  })

  it('typesDir 越出项目根时直接报错', () => {
    expect(() =>
      resolveTypesDir(projectRoot, { typesDir: '../outside' })
    ).toThrow(/"typesDir" option must stay inside the project root/)
  })
})
