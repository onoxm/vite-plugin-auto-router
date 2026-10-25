import { Link } from '@onoxm/auto-router-preset-react/navigation'
import { Outlet } from 'react-router'

export default () => {
  return (
    <>
      <h1>this is root</h1>

      <Link to="/">home</Link>
      {/* 基于 NavLink：end / className 函数等 active 能力与原生一致 */}
      <Link
        to="/about"
        end
        className={({ isActive }) => (isActive ? 'on' : '')}
      >
        about
      </Link>
      {/* 路径模式形态：params 的键由生成件推导，漏传会直接报错 */}
      <Link to={{ path: '/lib/[id]', params: { id: '7' } }}>lib 7</Link>

      {/* 命名形态：显式 name 与路径解耦，改目录名不影响这里 */}
      <Link to={{ name: 'libDetail', params: { id: '42' } }}>lib 42</Link>

      <Outlet />
    </>
  )
}
