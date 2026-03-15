import onoVitePluginAutoRoutes from '@onoxm/vite-plugin-auto-router'
// import onoVitePluginAutoRoutes from './plugin/src'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'
import { defineConfig } from 'vite'
import VueSetupExtend from 'vite-plugin-vue-setup-extend'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    VueSetupExtend(),
    tailwindcss(),
    onoVitePluginAutoRoutes({
      framework: 'vue',
      pagesDir: 'src/views',
      hmr: true
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve('./src')
    }
  }
})
