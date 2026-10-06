import { expect, it } from 'vitest'
import { generateRoutes } from '../../../plugin/src/core/generator'
import { vueAdapter } from '../../../plugin/src/core/framework-adapters'
import path from 'node:path'
import fs from 'node:fs'

it('实际生成 vue-test 的路由代码验证', async () => {
  const projectRoot = path.resolve(__dirname, '../../../../apps/vue-test')
  const outDir = fs.mkdtempSync(path.join(__dirname, '../.tmp-gen-vue-routes-'))
  const routesPath = path.join(outDir, 'autoRouter.ts')
  const resolvedPagesDir = path.resolve(projectRoot, 'src/views')
  let content = ''

  try {
    await generateRoutes({
      routesPath,
      lazy: false,
      isTs: true,
      keepHome: false,
      keepRoot: false,
      config: vueAdapter,
      configPattern: '**/*.meta.ts',
      resolvedPagesDir,
      projectRoot,
      onCodeGenerated: code => {
        content = code
      }
    })

    // 分组目录 `(marketing)` 不占 URL 段：pricing.vue 最终 path 必须是 /pricing；
    // groupChain 只服务于组内布局与预览，属于内部元数据，不得写进产物对象字面量
    // （否则 RouteRecordRaw 的 TS 多余属性检查会报错）。
    expect(content).toContain('"/pricing"')
    expect(content).not.toContain('groupChain')
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true })
  }
})
