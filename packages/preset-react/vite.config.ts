import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

const resolvePath = (filePath: string) =>
  fileURLToPath(new URL(filePath, import.meta.url))

/** 写进生成件头部的版本号，用于排查「增强包与主包版本不匹配」 */
const { version } = JSON.parse(
  readFileSync(resolvePath('./package.json'), 'utf-8')
) as { version: string }

export default defineConfig({
  define: {
    __ONOXM_PRESET_VERSION__: JSON.stringify(version)
  },
  build: {
    outDir: 'dist',
    lib: {
      // 两个入口：`.` 只含预设（Node 可加载），`./navigation` 才是运行时
      entry: {
        index: resolvePath('./src/index.ts'),
        navigation: resolvePath('./src/navigation.ts')
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`
    },
    rollupOptions: {
      // 契约类型全部是 `import type`；运行时依赖由应用侧提供。
      // `virtual:onoxm-auto-router/meta` 由主插件在用户项目里解析，不能打进产物
      external: [
        /^vite$/,
        /^node:/,
        /^react($|\/)/,
        /^react-router($|\/)/,
        /^virtual:onoxm-auto-router\//,
        /^@onoxm\/vite-plugin-auto-router($|\/)/
      ],
      output: {
        exports: 'named',
        comments: false
      }
    },
    minify: 'terser'
  },
  plugins: [
    dts({
      // `src/virtual-meta.d.ts` 必须在程序内，`link.ts` 才能解析虚拟模块。
      // 它只是环境声明，vite-plugin-dts 不会把输入 .d.ts 复制进产物
      include: ['src/**/*.ts'],
      compilerOptions: {
        removeComments: false
      }
    })
  ]
})
