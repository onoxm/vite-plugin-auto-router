/**
 * 相对模块说明符回归测试
 * @description 覆盖 `pagesDir` 位于路由文件所在目录**之下**的布局
 *              （如 `pagesDir: './src/router/pages'`）。
 *
 *              此时 `path.relative(dirname(routesPath), file)` 返回的是
 *              `pages/Home.tsx` 这类**不带前缀**的路径。若直接拼进
 *              `import(...)`，Vite 会把它当成裸模块（node_modules 包名）解析，
 *              dev 报 "Failed to resolve import"、build 直接失败。
 *
 *              默认布局 `pagesDir: './src/pages'` 恰好得到 `../pages/...`，
 *              掩盖了这个问题，所以这里显式构造触发布局。
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  reactAdapter,
  vueAdapter
} from '../../../plugin/src/core/framework-adapters'
import { generateRoutes } from '../../../plugin/src/core/generator'
import { DEFAULT_CONFIG_PATTERN } from '../../../plugin/src/utils'

/** 裸模块说明符：`import('` 之后既不是 `.` 也不是 `/` */
const BARE_DYNAMIC_IMPORT = /import\('(?!\.|\/)/

describe('相对模块说明符：pagesDir 位于路由文件目录之下', () => {
  let projectRoot: string
  let pagesDir: string
  let routesPath: string

  beforeEach(() => {
    projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-specifier-'))
    fs.writeFileSync(path.join(projectRoot, 'tsconfig.json'), '{}')
    pagesDir = path.join(projectRoot, 'src/router/pages')
    fs.mkdirSync(pagesDir, { recursive: true })
    routesPath = path.join(projectRoot, 'src/router/autoRouter.tsx')
  })

  afterEach(() => {
    fs.rmSync(projectRoot, { recursive: true, force: true })
  })

  const writePage = (name: string, ext: 'tsx' | 'vue'): void => {
    fs.writeFileSync(
      path.join(pagesDir, `${name}.${ext}`),
      ext === 'vue'
        ? '<template><div /></template>\n'
        : 'export default function Page() { return null }\n',
      'utf-8'
    )
  }

  const generate = async (
    lazy: boolean,
    config: typeof reactAdapter | typeof vueAdapter = reactAdapter
  ): Promise<string> => {
    let content = ''
    await generateRoutes({
      routesPath,
      lazy,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config,
      configPattern: DEFAULT_CONFIG_PATTERN,
      resolvedPagesDir: pagesDir,
      projectRoot,
      onCodeGenerated: code => {
        content = code
      }
    })
    return content
  }

  it('React eager 模式：同步 import 带 ./ 前缀', async () => {
    writePage('Home', 'tsx')
    const content = await generate(false)

    expect(content).toContain("from './pages/Home.tsx'")
  })

  it('React lazy 模式：动态 import 带 ./ 前缀（修复前为裸模块）', async () => {
    writePage('Home', 'tsx')
    const content = await generate(true)

    expect(content).toContain("import('./pages/Home.tsx')")
    expect(content).not.toMatch(BARE_DYNAMIC_IMPORT)
  })

  it('React Router lazy 模式：hydrateFallback 触发的动态 import 带 ./ 前缀', async () => {
    writePage('index', 'tsx')
    fs.writeFileSync(
      path.join(pagesDir, 'index.config.tsx'),
      'export default {\n  hydrateFallbackElement: <div />\n}\n',
      'utf-8'
    )

    const content = await generate(false)

    expect(content).toContain("import('./pages/index.tsx')")
    expect(content).not.toMatch(BARE_DYNAMIC_IMPORT)
  })

  it('Vue lazy 模式：动态 import 带 ./ 前缀（修复前为裸模块）', async () => {
    writePage('Home', 'vue')
    const content = await generate(true, vueAdapter)

    expect(content).toContain("import('./pages/Home.vue')")
    expect(content).not.toMatch(BARE_DYNAMIC_IMPORT)
  })
})
