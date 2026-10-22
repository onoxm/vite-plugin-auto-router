import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

const resolvePath = (filePath: string) =>
  fileURLToPath(new URL(filePath, import.meta.url))

export default defineConfig({
  build: {
    outDir: 'dist',
    lib: {
      entry: resolvePath('./src/index.ts'),
      formats: ['es'],
      // 与 package.json 的 main / exports 对齐
      fileName: () => 'index.js'
    },
    rollupOptions: {
      // 契约类型全部是 `import type`，运行时不依赖主包与框架
      external: [
        /^vite$/,
        /^node:/,
        /^react-router($|\/)/,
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
      include: ['src/**/*.ts'],
      compilerOptions: {
        removeComments: false
      }
    })
  ]
})
