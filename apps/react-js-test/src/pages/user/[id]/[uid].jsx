import { useLoaderData } from 'react-router'

export default () => {
  const { params } = useLoaderData()

  return (
    <h1>
      This is user id: {params.id} page has uid: {params.uid}
    </h1>
  )
}

export const routeConfig = {
  loader: ({ params }) => {
    return { params }
  }
}
