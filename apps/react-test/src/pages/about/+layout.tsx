import { Outlet } from 'react-router'
import type { RouteConfig } from 'virtual:onoxm-auto-router/react'

export const routeConfig: RouteConfig = {
  path: '/about1',
  hydrateFallbackElement: 'about fallback fallback'
}

export default () => {
  return (
    <>
      <h1>This is about layout</h1>

      <Outlet />
    </>
  )
}
