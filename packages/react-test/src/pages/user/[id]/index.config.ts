import { defineConfig } from 'virtual:onoxm-auto-router/react'
import { myAction } from '@/utils'

export default defineConfig({
  action: async function () {
    const abc = () => {
      myAction()
    }
    return abc()
  },
  loader: async ({ params }) => await { params }
})
