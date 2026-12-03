import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { generateRoutes } from '../../../plugin/src/core/generator'
import {
  reactAdapter,
  vueAdapter
} from '../../../plugin/src/core/framework-adapters'

function makeProject(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(__dirname, '../.tmp-inline-config-'))
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative)
    fs.mkdirSync(path.dirname(absolute), { recursive: true })
    fs.writeFileSync(absolute, content)
  }
  return root
}

const ABOUT_PAGE = `import { pageTitle } from './meta'

export const routeConfig = {
  path: '/about-us',
  name: 'about',
  loader: () => pageTitle
}

export default function About() {
  return <div>{pageTitle}</div>
}
`

async function generate(
  projectRoot: string,
  routeConfigName: string | null,
  framework: 'react' | 'vue' = 'react'
): Promise<string> {
  let code = ''
  await generateRoutes({
    routesPath: path.join(
      projectRoot,
      framework === 'react'
        ? 'src/router/autoRouter.tsx'
        : 'src/router/autoRouter.ts'
    ),
    lazy: false,
    isTs: true,
    keepHome: false,
    keepRoot: false,
    config: framework === 'react' ? reactAdapter : vueAdapter,
    configPattern: '**/*config.{ts,js}',
    resolvedPagesDir: path.join(projectRoot, 'src/pages'),
    projectRoot,
    routeConfigName,
    onCodeGenerated: generated => {
      code = generated
    }
  })
  return code
}

describe('页面内联配置 — 生成链路', () => {
  it('开启时读取内联配置，并只搬运配置值引用到的 import', async () => {
    const root = makeProject({
      'src/pages/about.tsx': ABOUT_PAGE,
      'src/pages/meta.ts': `export const pageTitle = 'About'\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const code = await generate(root, 'routeConfig')

      expect(code).toContain('path: "/about-us"')
      // 严格 L2：只复制 import，不复制同文件定义
      expect(code).toMatch(/from '[^']*meta'/)
      expect(code).toContain('loader: () => pageTitle')
      expect(code).not.toContain('heading')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('关闭时生成结果与没有该功能一致', async () => {
    const root = makeProject({
      'src/pages/about.tsx': ABOUT_PAGE,
      'src/pages/meta.ts': `export const pageTitle = 'About'\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const code = await generate(root, null)

      expect(code).not.toContain('/about-us')
      expect(code).not.toContain('pageTitle')
      expect(code).not.toContain('aboutHeading')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('自定义导出名生效', async () => {
    const root = makeProject({
      'src/pages/about.tsx': ABOUT_PAGE.replace('routeConfig', 'pageCfg'),
      'src/pages/meta.ts': `export const pageTitle = 'About'\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const code = await generate(root, 'pageCfg')
      expect(code).toContain('path: "/about-us"')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('Vue SFC：配置写在普通 <script> 块里时生效', async () => {
    const root = makeProject({
      'src/pages/about.vue': `<template>
  <div class="routeConfig">about</div>
</template>

<script lang="ts">
export const routeConfig = { path: '/vue-about' }
</script>
`,
      'src/router/autoRouter.ts': ''
    })

    try {
      const code = await generate(root, 'routeConfig', 'vue')
      expect(code).toContain('path: "/vue-about"')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('内联配置与独立配置文件并存时报错', async () => {
    const root = makeProject({
      'src/pages/about.tsx': ABOUT_PAGE,
      'src/pages/about.config.ts': `export default { name: 'external' }\n`,
      'src/pages/meta.ts': `export const pageTitle = 'About'\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await expect(generate(root, 'routeConfig')).rejects.toThrow(
        /both an inline route config export and a separate config file/
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('自定义名形状不符时报错并带上文件路径', async () => {
    const root = makeProject({
      'src/pages/about.tsx': `export const pageCfg = 'nope'\nexport default function About() { return null }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await expect(generate(root, 'pageCfg')).rejects.toThrow(
        /about\.tsx: "pageCfg" is exported but is not a valid route configuration/
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('默认名形状不符时告警并跳过', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = makeProject({
      'src/pages/about.tsx': `export const routeConfig = 'nope'\nexport default function About() { return null }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const code = await generate(root, 'routeConfig')
      expect(code).toContain('path: "/about"')
      expect(
        warnSpy.mock.calls.some(call =>
          String(call[0]).includes('is not a valid route configuration')
        )
      ).toBe(true)
    } finally {
      warnSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('引用本文件顶层定义时报错并给出文件路径与定义名', async () => {
    const root = makeProject({
      'src/pages/about.tsx': `const base = { path: '/x' }\nexport const routeConfig = base\nexport default function About() { return null }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await expect(generate(root, 'routeConfig')).rejects.toThrow(
        /about\.tsx: "routeConfig" references top-level definition\(s\) "base"/
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('内联配置字段取值非法时报错', async () => {
    const root = makeProject({
      'src/pages/about.tsx': `export const routeConfig = { path: '/about', asIndex: 'yes' }\nexport default function About() { return null }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      await expect(generate(root, 'routeConfig')).rejects.toThrow(
        /"asIndex" must be a boolean: ".*about\.tsx" sets asIndex: "yes"/
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('独立配置文件字段取值非法时只告警，不打断构建', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = makeProject({
      'src/pages/about.tsx': `export default function About() { return null }\n`,
      'src/pages/about.config.ts': `export default { type: 'warp' }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const code = await generate(root, 'routeConfig')
      expect(code).toContain('path: "/about"')
      expect(
        warnSpy.mock.calls.some(call =>
          String(call[0]).includes(`"type" must be 'single' or 'wrap'`)
        )
      ).toBe(true)
    } finally {
      warnSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
