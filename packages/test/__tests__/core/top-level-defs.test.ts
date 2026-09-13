/**
 * 配置文件顶层定义重命名的端到端测试
 * @description 配置文件里的顶层 const / function 会被重命名（加路径前缀）后注入生成的路由文件，
 *              文件内的引用则由 replaceVariableReferences 改写。此处验证两件事：
 *                1. 字符串字面量文本不被误改（顶层单字符变量名曾会改写字符串内容）；
 *                2. 模板字面量 `${...}` 插值内的引用仍能正常改写。
 *              配置放在嵌套目录下，才能让顶层定义带出非空的路径前缀（`a` → `admina`）。
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { generateRoutes } from '../../../plugin/src/core/generator'
import { reactAdapter } from '../../../plugin/src/core/framework-adapters'
import { DEFAULT_CONFIG_PATTERN } from '../../../plugin/src/utils'

describe('配置文件顶层定义重命名 - 端到端', () => {
  let tmpDir: string

  afterEach(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  async function generateWithConfig(configSource: string): Promise<string> {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ono-toplevel-'))
    fs.writeFileSync(path.join(tmpDir, 'tsconfig.json'), '{}')
    fs.mkdirSync(path.join(tmpDir, 'src/pages/admin'), { recursive: true })
    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/admin/index.tsx'),
      'export default function Admin() { return null }\n'
    )
    fs.writeFileSync(
      path.join(tmpDir, 'src/pages/admin/index.config.ts'),
      configSource
    )

    let content = ''
    await generateRoutes({
      routesPath: path.join(tmpDir, 'src/router/autoRouter.tsx'),
      lazy: false,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: reactAdapter,
      configPattern: DEFAULT_CONFIG_PATTERN,
      resolvedPagesDir: path.join(tmpDir, 'src/pages'),
      projectRoot: tmpDir,
      onCodeGenerated: code => {
        content = code
      }
    })
    return content
  }

  it('单字符顶层定义：声明与字符串文本都保持原样，插值引用被重命名', async () => {
    // src/pages/admin/index.config.ts → 路径前缀 admin + indexconfig + 原名 a
    const RENAMED = 'adminindexconfiga'

    const content = await generateWithConfig(
      [
        "const a = '/a/b'",
        '',
        'export default {',
        "  type: 'single',",
        '  meta: () => ({ route: a, label: `a/${a}` })',
        '}'
      ].join('\n')
    )

    // 顶层声明的变量名被重命名，其字符串字面量的内容保持原样
    expect(content).toContain(`const ${RENAMED} = '/a/b'`)
    // 修复前字符串文本会被一并改写为 'adminindexconfiga/b'
    expect(content).not.toContain(`${RENAMED}/b`)
    // 普通标识符引用被重命名
    expect(content).toContain(`route: ${RENAMED}`)
    // 模板字面量：文本部分保留，插值部分按代码改写
    expect(content).toContain('`a/${' + RENAMED + '}`')
  })
})
