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
  const read = (file: string) => fs.readFileSync(file, 'utf-8')

  it('creates src/vite-env.d.ts with the types reference', () => {
    ensureVirtualModuleTypes(projectRoot)

    expect(read(srcViteEnv())).toBe(`${TYPES_REFERENCE}\n`)
    // 未使用 preset 时不产生任何额外文件
    expect(
      fs.existsSync(path.join(projectRoot, 'onoxm-auto-router.d.ts'))
    ).toBe(false)
  })

  it('appends the types reference to existing env content', () => {
    const existing = '/// <reference types="vite/client" />\n'
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(srcViteEnv(), existing, 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    expect(read(srcViteEnv())).toBe(`${existing}\n${TYPES_REFERENCE}\n`)
  })

  it('is idempotent', () => {
    ensureVirtualModuleTypes(projectRoot)
    const first = read(srcViteEnv())

    ensureVirtualModuleTypes(projectRoot)

    expect(read(srcViteEnv())).toBe(first)
  })

  it('falls back to root vite-env.d.ts when src/ has none', () => {
    fs.writeFileSync(rootViteEnv(), '/// root env\n', 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    expect(fs.existsSync(srcViteEnv())).toBe(false)
    expect(read(rootViteEnv())).toBe(`/// root env\n\n${TYPES_REFERENCE}\n`)
  })

  it('prefers src/vite-env.d.ts over root when both exist', () => {
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(srcViteEnv(), '/// src env\n', 'utf-8')
    fs.writeFileSync(rootViteEnv(), '/// root env\n', 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    expect(read(srcViteEnv())).toBe(`/// src env\n\n${TYPES_REFERENCE}\n`)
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

  it('returns the env file directory, i.e. src by default', () => {
    expect(resolveTypesDir(projectRoot)).toBe('src')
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
})
