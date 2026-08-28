import onoVitePluginAutoRoutes from '@onoxm/vite-plugin-auto-router/vue'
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
      pagesDir: './src/views',
      lazy: false,
      configPattern: '**/*.meta.ts',
      virtualModule: true
      // hmr: false
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve('./src')
    }
  }
})
