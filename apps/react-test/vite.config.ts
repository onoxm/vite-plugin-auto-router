import { preset } from '@onoxm/auto-router-preset-react'
import { log } from '@onoxm/vite-plugin-auto-router/log'
import autoRoutes from '@onoxm/vite-plugin-auto-router/react'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    autoRoutes({
      lazy: false,
      routeConfig: 'routeConfig',
      preset: [log.tree, preset]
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
