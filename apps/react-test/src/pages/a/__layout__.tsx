import { Outlet } from 'react-router'

export default () => {
  return (
    <>
      <h1>this is a layout</h1>
      <Outlet />
    </>
  )
}

export const routeConfig = {
  path: '[currentPath]b'
}
