import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'
import { postProcessDts } from './scripts/dts-postprocess'

const resolvePath = (filePath: string) =>
  fileURLToPath(new URL(filePath, import.meta.url))

export default defineConfig({
  build: {
    outDir: 'dist',
    lib: {
      entry: {
        index: resolvePath('./src/index.ts'), // 主入口
        react: resolvePath('./src/react.ts'), // React 入口
        vue: resolvePath('./src/vue.ts'), // Vue 入口
        'preset-render': resolvePath('./src/preset-render.ts'), // preset 共用渲染
        log: resolvePath('./src/log.ts') // 内置日志预设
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
    dts({
      // 必须覆盖 src 全部源码目录：产物 .d.ts 之间会互相引用
      // （如 vite-plugin/index.d.ts → ../core/routes-cache），
      // 只列入口文件会让 dist/src/{core,parser,utils} 缺失，导致类型链断裂
      include: [
        'src/index.ts',
        'src/react.ts',
        'src/vue.ts',
        'src/preset.ts',
        'src/preset-render.ts',
        'src/log.ts',
        'src/virtual.d.ts',
        'src/vite-plugin/**/*.ts',
        'src/core/**/*.ts',
        'src/parser/**/*.ts',
        'src/utils/**/*.ts'
      ],
      compilerOptions: {
        // 保留 JSDoc：插件选项的注释需要进入 .d.ts 供 IDE 提示
        removeComments: false
      },
      // 产物后处理见 scripts/dts-postprocess.ts（虚拟声明拷贝 + 注释剥离）
      afterBuild() {
        postProcessDts()
      }
    })
  ]
})
