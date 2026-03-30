import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'), // 主入口
        react: resolve(__dirname, 'src/react.ts'), // React 入口
        vue: resolve(__dirname, 'src/vue.ts'), // Vue 入口
        'generate-react-routes': resolve(
          __dirname,
          'src/generateReactRoutes/index.ts'
        ),
        'generate-react-routes-hmr': resolve(
          __dirname,
          'src/generateReactRoutesHMR/index.ts'
        ),
        'generate-vue-routes': resolve(
          __dirname,
          'src/generateVueRoutes/index.ts'
        ),
        'generate-vue-routes-hmr': resolve(
          __dirname,
          'src/generateVueRoutesHMR/index.ts'
        ),
        utils: resolve(__dirname, 'src/utils/index.ts')
      },
      formats: ['es', 'cjs']
    },
    rollupOptions: {
      external: [
        /^vite$/,
        /^node:/,
        /^fast-glob$/,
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
