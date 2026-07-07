import { expect, it } from 'vitest'
import { generateRoutes } from '../../../plugin/src/core/generator'
import { reactAdapter } from '../../../plugin/src/core/framework-adapters'
import path from 'node:path'
import fs from 'node:fs'

it('实际生成 react-test 的 autoRouter.tsx 验证', async () => {
  const projectRoot = path.resolve(__dirname, '../../../react-test')
  const routesPath = path.resolve(projectRoot, 'src/router/autoRouter.tsx')
  const resolvedPagesDir = path.resolve(projectRoot, 'src/pages')

  await generateRoutes({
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

  expect(content).toContain("import { myAction, myLoader } from '../utils'")
  expect(content).toContain('myAction()')
  expect(content).toContain('myLoader()')
  expect(content).not.toContain('<start>')
  expect(content).not.toContain('</end>')
})
