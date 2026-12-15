import { Outlet } from 'react-router'

export default () => {
  return (
    <>
      <h1>This is about layout</h1>

      <Outlet />
    </>
  )
}

export const routeConfig = {
  path: '/about1',
  hydrateFallbackElement: <div>about fallback fallback</div>
}
