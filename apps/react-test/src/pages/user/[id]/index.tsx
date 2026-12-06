import { useLoaderData } from 'react-router'
import { myAction } from '@/utils'
import type { RouteConfig } from 'virtual:onoxm-auto-router/react'

export default () => {
  const { params } = useLoaderData()
  return <h1>This is user page has id: {params.id}</h1>
}

export const routeConfig: RouteConfig = {
  action: async function () {
    const abc = () => {
      myAction()
    }
    return abc()
  },
  loader: async ({ params }) => await { params }
}
