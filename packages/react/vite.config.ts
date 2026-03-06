import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react-swc'
import path from 'node:path'
import { defineConfig } from 'vite'
import onoVitePluginAutoRoutes from './plugins/src'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    onoVitePluginAutoRoutes({
      framework: 'react',
      pagesDir: 'src/pages',
      routesFile: 'src/router/autoRoutes.js'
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
