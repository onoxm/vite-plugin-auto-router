import { preset } from '@onoxm/auto-router-preset-vue'
import autoRouter from '@onoxm/vite-plugin-auto-router/vue'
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
    autoRouter({
      pagesDir: './src/views',
      lazy: false,
      configPattern: '**/*.meta.ts',
      routeConfig: 'routeConfig',
      preset
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve('./src')
    }
  }
})
