import { copyFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import dts from 'vite-plugin-dts'

/**
 * 拷贝已有的 .d.ts 文件到 dist（vite-plugin-dts 只从 .ts 生成 .d.ts，不拷贝已有声明文件）
 */
function copyVirtualDts(): Plugin {
  return {
    name: 'copy-virtual-dts',
    closeBundle() {
      const src = resolve(__dirname, 'src/virtual.d.ts')
      const dest = resolve(__dirname, 'dist/src/virtual.d.ts')
      mkdirSync(resolve(__dirname, 'dist/src'), { recursive: true })
      copyFileSync(src, dest)
    }
  }
}

export default defineConfig({
  build: {
    outDir: 'dist',
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'), // 主入口
        react: resolve(__dirname, 'src/react.ts'), // React 入口
        vue: resolve(__dirname, 'src/vue.ts') // Vue 入口
      },
      formats: ['es']
    },
    rollupOptions: {
      external: [
        /^vite$/,
        /^node:/,
        /^react-router($|\/)/,
        /^vue-router($|\/)/
      ],
      output: {
        exports: 'named',
        comments: false,
        chunkFileNames: 'core-[hash].js'
      }
    },
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: false,
        drop_debugger: true
      },
      format: {
        comments: false
      }
    }
  },
  plugins: [
    copyVirtualDts(),
    dts({
      include: [
        'src/index.ts',
        'src/react.ts',
        'src/vue.ts',
        'src/virtual.d.ts',
        'src/vite-plugin/**/*.ts'
      ],
      compilerOptions: {
        removeComments: true
      }
    })
  ]
})
