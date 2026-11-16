import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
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

const heading = pageTitle

export const routeConfig = {
  path: '/about-us',
  name: 'about',
  loader: () => heading
}

export default function About() {
  return <div>{heading}</div>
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
  it('开启时读取内联配置，并只搬运闭包内的定义与 import', async () => {
    const root = makeProject({
      'src/pages/about.tsx': ABOUT_PAGE,
      'src/pages/meta.ts': `export const pageTitle = 'About'\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const code = await generate(root, 'routeConfig')

      expect(code).toContain('path: "/about-us"')
      // 闭包内的同文件定义被搬运（重命名后）
      expect(code).toMatch(/const aboutheading = pageTitle/)
      // 闭包内的 import 被搬运到生成文件
      expect(code).toMatch(/from '[^']*meta'/)
      expect(code).toContain('loader: () => aboutheading')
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

  it('Vue SFC：配置写在 <script> 块里时生效', async () => {
    const root = makeProject({
      'src/pages/about.vue': `<template>
  <div class="routeConfig">about</div>
</template>

<script setup lang="ts">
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

  it('默认名形状不符时静默跳过', async () => {
    const root = makeProject({
      'src/pages/about.tsx': `export const routeConfig = 'nope'\nexport default function About() { return null }\n`,
      'src/router/autoRouter.tsx': ''
    })

    try {
      const code = await generate(root, 'routeConfig')
      expect(code).toContain('path: "/about"')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
