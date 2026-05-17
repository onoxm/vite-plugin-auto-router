import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'), // 主入口
        react: resolve(__dirname, 'src/react.ts'), // React 入口
        vue: resolve(__dirname, 'src/vue.ts') // Vue 入口
      },
      formats: ['es', 'cjs']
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
        manualChunks: undefined,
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
    dts({
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      outDir: 'dist',
      rollupTypes: true,
      compilerOptions: {
        removeComments: true
      }
    })
  ]
})
