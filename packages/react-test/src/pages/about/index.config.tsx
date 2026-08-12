import { defineConfig } from '@/router/autoRouter'

export default defineConfig({
  path: '/about1',
  type: 'wrap',
  HydrateFallback: () => <div>about fallback fallback</div>
})
