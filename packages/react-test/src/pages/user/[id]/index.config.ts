import { defineConfig } from '@/router/autoRouter'

export default defineConfig({
  action: () => {},
  loader({ params }) {
    return { params }
  }
})
