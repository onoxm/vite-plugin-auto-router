import { useLoaderData } from 'react-router'

export default () => {
  const { params } = useLoaderData()
  return <h1>This is user page has id: {params.id}</h1>
}

export const routeConfig = {
  action: async function () {
    const abc = () => {}
    return abc()
  },
  loader: async ({ params }) => await { params }
}
