import { Link, Outlet } from 'react-router'

export default () => {
  return (
    <>
      <h1>this is root</h1>

      <Link to="/">home</Link>
      <Link to="/about">about</Link>

      <Outlet />
    </>
  )
}
