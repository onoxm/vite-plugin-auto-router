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
      routeConfigName: 'routeConfig',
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

    // 目录级布局 `__layout__`：容器承载布局组件与布局配置（path 改名落在容器上），
    // 页面降为 index 子路由 —— 与 `type: 'wrap'` 吞掉 index 层不同（a 页已实迁）
    expect(content).toContain('path: "/ab"')
    expect(content).toContain('element: <AppsReactTestPagesALayout />')
    expect(content).toMatch(/index: true,\s*element: <AppsReactTestPagesA \/>/)

    // about 目录：子树级字段（path 改名、hydration 兜底）写在 `__layout__.tsx` 的内联
    // `routeConfig` 里；含兜底的容器按既有规则转成 router lazy —— 布局组件因此不走顶层静态 import
    expect(content).toContain('path: "/about1"')
    expect(content).toContain(
      'hydrateFallbackElement: "about fallback fallback"'
    )
    expect(content).toMatch(
      /lazy: \(\) => import\('.*about\/__layout__\.tsx'\)/
    )
    // about/index.tsx 的源码里含带引号的正则字面量（回归夹具）：扫描器若不把正则整体
    // 跳过，正则里的 `"` 会被当字符串定界符吞掉下面的 `export default`，本页随之被
    // hasDefaultExport 预检剔除 —— 这条 index 断言就是该回归的哨兵
    expect(content).toMatch(
      /index: true,\s*element: <AppsReactTestPagesAbout \/>/
    )
    expect(content).toContain('path: "content"')
    // content.tsx 的内联 `asIndex: true`：产出 `{ path: 'content', children: [{ index: true, element }] }`
    expect(content).toMatch(
      /path: "content",\s*children: \[\s*\{\s*index: true,\s*element: <AppsReactTestPagesAboutContent \/>/
    )
    expect(content).not.toContain('AppsReactTestPagesAboutLayout')

    // 分组目录 `(marketing)` 不占 URL 段：布局容器即 React Router 的 pathless
    // layout route（**没有 path 字段**），组内页面降为相对 path
    expect(content).toMatch(
      /\{\s*element: <AppsReactTestPagesMarketingLayout \/>/
    )
    expect(content).toContain('path: "pricing"')

    // 内部元数据（分组链 / 布局链 / 布局标记）不得写进产物对象字面量
    // （否则 RouteObject 的 TS 多余属性检查会报错）
    expect(content).not.toContain('groupChain')
    expect(content).not.toContain('layoutChain')
    expect(content).not.toContain('isLayout')
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true })
  }
})
