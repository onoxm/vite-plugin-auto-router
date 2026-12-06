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
      routeConfigName: 'routeConfig',
      resolvedPagesDir,
      projectRoot,
      onCodeGenerated: code => {
        content = code
      }
    })

    // 分组目录 `(marketing)` 不占 URL 段：组内页面直接落到 `/pricing`
    // （分组布局在 Vue 侧无法表达 —— 空 path 容器会抢 "/"，插件直接报错；
    //   故 demo 里只演示「分组 + 页面」，布局演示留在有段的目录）
    expect(content).toContain('path: "/pricing"')

    // 目录级布局 `__layout__`：容器承载布局组件与布局配置（name 落在容器上），
    // index 层保留（空 path 的默认子路由）—— 与 `type: 'wrap'` 不同（a 视图已实迁）
    expect(content).toContain('component: AppsVueTestViewsALayout')
    expect(content).toMatch(/path: "",\s*component: AppsVueTestViewsA\b/)

    // user 目录实迁：容器 + index 页面（空 path 默认子路由），[userId] 降为相对段
    expect(content).toMatch(
      /path: "\/user",\s*component: AppsVueTestViewsUserLayout/
    )
    expect(content).toMatch(/path: "",\s*component: AppsVueTestViewsUser\b/)

    // a/b 目录实迁：嵌套布局容器，path 改名 [currentPath]a、name 落在容器上
    expect(content).toMatch(
      /path: "ba",\s*component: AppsVueTestViewsABLayout,\s*name: "b"/
    )
    expect(content).toMatch(/path: "",\s*component: AppsVueTestViewsAB\b/)

    // 内部元数据（分组链 / 布局链 / 布局标记）不得写进产物对象字面量
    // （否则 RouteRecordRaw 的 TS 多余属性检查会报错）
    expect(content).not.toContain('groupChain')
    expect(content).not.toContain('layoutChain')
    expect(content).not.toContain('isLayout')
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true })
  }
})
