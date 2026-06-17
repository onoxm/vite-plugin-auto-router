import { expect, it } from 'vitest'
import { generateRoutes, reactAdapter } from '../../plugin/src/core/generator'
import path from 'node:path'
import fs from 'node:fs'

it('实际生成 react-test 的 autoRouter.tsx 验证', () => {
  const projectRoot = path.resolve(__dirname, '../../react-test')
  const routesPath = path.resolve(projectRoot, 'src/router/autoRouter.tsx')
  const resolvedPagesDir = path.resolve(projectRoot, 'src/pages')

  generateRoutes({
    routesPath,
    lazy: false,
    isTs: true,
    keepHome: false,
    keepRoot: false,
    config: reactAdapter,
    configPattern: '**/*config.{ts,js}',
    resolvedPagesDir,
    projectRoot
  })

  const content = fs.readFileSync(routesPath, 'utf-8')
  console.log('=== Generated autoRouter.tsx ===')
  console.log(content.slice(0, 2000))
  console.log('...')
  console.log('=== End ===')

  // 验证关键内容：来自多个 config 文件的同名 import 已合并
  expect(content).toContain("import { myAction, myLoader } from '../utils'")
  expect(content).toContain('myAction()')
  expect(content).toContain('myLoader()')
  expect(content).not.toContain('<start>')
  expect(content).not.toContain('</end>')
  // 路径转换正确：../../utils 相对 config 文件 (pages/lib/) → src/utils.ts
  // 从 autoRouter.tsx (src/router/) 到 src/utils.ts 的相对路径 → ../utils
  console.log('✓ 验证通过')
})
