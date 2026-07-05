import { defineConfig } from '@/router/autoRouter'
import { myAction, myLoader } from '../../utils'

const def = <T>(callback: () => T) => {
  callback()
}

export default defineConfig({
  action: async function () {
    return myAction()
  },
  loader: ({ params }) => {
    const ghi = <T>(callback: () => T) => {
      def(callback)
    }
    ghi(myLoader)
    myLoader()
    myLoader()
    const abc = {
      id: params.id,
      name: 'lib'
    }
    return abc
  }
})
