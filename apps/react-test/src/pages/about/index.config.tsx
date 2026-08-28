import { defineConfig } from 'virtual:onoxm-auto-router/react'

export default defineConfig({
  path: '/about1',
  type: 'wrap',
  HydrateFallback: () => <div>about fallback fallback</div>
})
