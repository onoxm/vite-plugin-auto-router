import onoVitePluginAutoRoutes from '@onoxm/vite-plugin-auto-router/vue'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { exec } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import { defineConfig } from 'vite'
import VueSetupExtend from 'vite-plugin-vue-setup-extend'

const execAsync = promisify(exec)

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    VueSetupExtend(),
    tailwindcss(),
    onoVitePluginAutoRoutes({
      pagesDir: './src/views',
      lazy: false,
      configPattern: '**/*.meta.ts',
      // hmr: false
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
  resolve: {
    alias: {
      '@': path.resolve('./src')
    }
  }
})
