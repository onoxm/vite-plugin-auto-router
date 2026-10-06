import { expect, it } from 'vitest'
import { generateRoutes } from '../../../plugin/src/core/generator'
import { reactAdapter } from '../../../plugin/src/core/framework-adapters'
import path from 'node:path'
import fs from 'node:fs'

it('实际生成 react-test 的路由代码验证', async () => {
  const projectRoot = path.resolve(__dirname, '../../../../apps/react-test')
  const outDir = fs.mkdtempSync(
    path.join(__dirname, '../.tmp-gen-react-routes-')
  )
  const routesPath = path.join(outDir, 'autoRouter.tsx')
  const resolvedPagesDir = path.resolve(projectRoot, 'src/pages')
  let content = ''

  try {
    await generateRoutes({
      routesPath,
      lazy: false,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: reactAdapter,
      configPattern: '**/*config.{ts,js}',
      resolvedPagesDir,
      projectRoot,
      onCodeGenerated: code => {
        content = code
      }
    })

    const expectedUtilsImport = path
      .relative(outDir, path.resolve(projectRoot, 'src/utils'))
      .replace(/\\/g, '/')

    expect(content).toContain(
      `import { myAction, myLoader } from '${expectedUtilsImport}'`
    )
    expect(content).toContain('myAction()')
    expect(content).toContain('myLoader()')
    expect(content).not.toContain('<start>')
    expect(content).not.toContain('</end>')

    // 分组目录 `(marketing)` 不占 URL 段：pricing.tsx 最终 path 必须是 /pricing；
    // groupChain 只服务于组内布局与预览，属于内部元数据，不得写进产物对象字面量
    // （否则 RouteObject 的 TS 多余属性检查会报错）。
    expect(content).toContain('"/pricing"')
    expect(content).not.toContain('groupChain')
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true })
  }
})
