import { defineConfig } from 'virtual:onoxm-auto-router/react'
import { myAction, myLoader } from '../../utils'

const name = 'lib'

const def = <T>(callback: () => T) => {
  callback()
}

export default defineConfig({
  name: 'libDetail',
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
      name
    }
    return abc
  }
})
