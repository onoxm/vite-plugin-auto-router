import { useLoaderData } from 'react-router'

export default () => {
  const { id } = useLoaderData()
  return <h1>This is book id: {id}</h1>
}
