import onoVitePluginAutoRoutes from '@onoxm/vite-plugin-auto-router/react'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'
import { exec } from 'node:child_process'
import { promisify } from 'node:util'

const execAsync = promisify(exec)

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    onoVitePluginAutoRoutes({
      lazy: false,
      // hmr: true
      // 格式化示例（可选）
      onGenerated: async filePaths => {
        for (const filePath of filePaths) {
          try {
            await execAsync(`npx oxfmt "${filePath}"`)
            console.log(`Formatted: ${filePath}`)
          } catch (error) {
            console.warn(`Failed to format: ${filePath}`)
          }
        }
      }
    })
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            return 'dependencies'
          }
          return 'index'
        }
      }
    }
  },
  resolve: {
    alias: {
      '@': path.resolve('./src'),
      '@comp': path.resolve('./src/components'),
      '@api': path.resolve('./src/api')
    }
  }
})
