import onoVitePluginAutoRoutes from '@onoxm/vite-plugin-auto-router'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react-swc'
import path from 'node:path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    onoVitePluginAutoRoutes({
      framework:'react',
      // hmr: true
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
