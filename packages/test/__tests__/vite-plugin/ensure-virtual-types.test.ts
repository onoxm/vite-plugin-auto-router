import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ensureVirtualModuleTypes } from '../../../plugin/src/vite-plugin/ensure-virtual-types'

const REFERENCE_LINE =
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

  it('creates src/vite-env.d.ts when no env file exists', () => {
    expect(fs.existsSync(srcViteEnv())).toBe(false)
    expect(fs.existsSync(rootViteEnv())).toBe(false)

    ensureVirtualModuleTypes(projectRoot)

    expect(fs.existsSync(srcViteEnv())).toBe(true)
    const content = fs.readFileSync(srcViteEnv(), 'utf-8')
    expect(content).toContain(REFERENCE_LINE)
  })

  it('appends reference to existing src/vite-env.d.ts without reference', () => {
    const existing = '/// <reference types="vite/client" />\n'
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(srcViteEnv(), existing, 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    const content = fs.readFileSync(srcViteEnv(), 'utf-8')
    expect(content).toContain('/// <reference types="vite/client" />')
    expect(content).toContain(REFERENCE_LINE)
    // 原内容在前，reference 在后，中间空一行
    expect(content).toBe(
      `/// <reference types="vite/client" />\n\n${REFERENCE_LINE}\n`
    )
  })

  it('is idempotent when reference already present', () => {
    const existing = `/// <reference types="vite/client" />\n\n${REFERENCE_LINE}\n`
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(srcViteEnv(), existing, 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    const content = fs.readFileSync(srcViteEnv(), 'utf-8')
    expect(content).toBe(existing)
    // 不应重复追加
    const occurrences = content.split(REFERENCE_LINE).length - 1
    expect(occurrences).toBe(1)
  })

  it('handles empty existing file', () => {
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(srcViteEnv(), '', 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    const content = fs.readFileSync(srcViteEnv(), 'utf-8')
    expect(content).toBe(`${REFERENCE_LINE}\n`)
  })

  it('falls back to root vite-env.d.ts when src/ has none', () => {
    fs.writeFileSync(
      rootViteEnv(),
      '/// <reference types="vite/client" />\n',
      'utf-8'
    )

    ensureVirtualModuleTypes(projectRoot)

    expect(fs.existsSync(srcViteEnv())).toBe(false)
    const content = fs.readFileSync(rootViteEnv(), 'utf-8')
    expect(content).toContain(REFERENCE_LINE)
  })

  it('prefers src/vite-env.d.ts over root when both exist', () => {
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(srcViteEnv(), '/// src env\n', 'utf-8')
    fs.writeFileSync(rootViteEnv(), '/// root env\n', 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    const srcContent = fs.readFileSync(srcViteEnv(), 'utf-8')
    const rootContent = fs.readFileSync(rootViteEnv(), 'utf-8')
    expect(srcContent).toContain(REFERENCE_LINE)
    // 根目录文件保持原样不被触碰
    expect(rootContent).toBe('/// root env\n')
  })

  it('preserves existing multiline content when appending', () => {
    const existing = `/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_TITLE: string
}
`
    fs.mkdirSync(path.dirname(srcViteEnv()), { recursive: true })
    fs.writeFileSync(srcViteEnv(), existing, 'utf-8')

    ensureVirtualModuleTypes(projectRoot)

    const content = fs.readFileSync(srcViteEnv(), 'utf-8')
    expect(content).toContain('interface ImportMetaEnv')
    expect(content).toContain('readonly VITE_APP_TITLE: string')
    expect(content.endsWith(`${REFERENCE_LINE}\n`)).toBe(true)
  })
})
