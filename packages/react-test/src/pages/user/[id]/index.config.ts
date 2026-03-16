import { defineConfig } from '@/router/autoRouter'

export default defineConfig({
  action: async function () {
    const abc = () => {}
    return abc()
  },
  loader: async ({ params }) => await { params }
})
