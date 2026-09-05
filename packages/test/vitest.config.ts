import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

const resolvePath = (filePath: string) =>
  fileURLToPath(new URL(filePath, import.meta.url))

export default defineConfig({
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
      clean: true // 清空之前输出
      // 若需忽略工具类或入口，可用 exclude 补充
      // exclude: ['**/node_modules/**', '**/dist/**']
    }
  }
})
