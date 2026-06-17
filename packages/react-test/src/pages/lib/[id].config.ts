import { defineConfig } from '@/router/autoRouter'
import { myAction, myLoader } from '../../utils'

export default defineConfig({
  action: async function () {
    return myAction()
  },
  loader: ({ params }) => {
    myLoader()
    return { params }
  }
})
