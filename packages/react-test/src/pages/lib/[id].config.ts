import { defineConfig } from '@/router/autoRouter'
import { myAction, myLoader } from '../../utils'

export default defineConfig({
  action: async function () {
    return myAction()
  },
  loader: ({ params }) => {
    const def = <T>(callback: () => T) => {
      callback()
    }
    def(myLoader)
    myLoader()
    myLoader()
    const abc = {
      id: params.id,
      name: 'lib'
    }
    return abc
  }
})
