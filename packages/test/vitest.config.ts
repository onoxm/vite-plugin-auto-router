import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

const resolvePath = (filePath: string) =>
  fileURLToPath(new URL(filePath, import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      // preset 源码从主包 Node 侧入口取渲染 helper；测试直接跑源码，不依赖 dist
      '@onoxm/vite-plugin-auto-router/preset-render': resolvePath(
        '../plugin/src/preset-render.ts'
      )
    }
  },
  test: {
    include: ['__tests__/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8', // 与当前一致
      reporter: ['text', 'html'], // 输出报表
      // plugin 源码在 packages/test 根目录之外，必须开启
      allowExternal: true,
      // Windows 下 fileURLToPath 产生反斜杠，glob 匹配不到正斜杠路径，需统一为正斜杠
      include: [resolvePath('../plugin/src/**/*.{ts,tsx}').replace(/\\/g, '/')],
      // 纯类型声明文件和纯 re-export 的 barrel 文件没有运行时代码（V8 覆盖率恒为 0%），排除掉
      exclude: [
        '**/*.d.ts',
        '**/vite-plugin/types.ts',
        '**/parser/index.ts',
        '**/utils/index.ts',
        '**/vite-plugin/index.ts'
      ],
      clean: true // 清空之前输出
    }
  }
})
