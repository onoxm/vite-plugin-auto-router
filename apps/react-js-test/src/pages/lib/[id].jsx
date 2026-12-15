import { useLoaderData } from 'react-router'

export default () => {
  const { params } = useLoaderData()
  return <h1>This is book id: {params.id}</h1>
}

export const routeConfig = {
  loader: ({ params }) => {
    return { params }
  }
}
