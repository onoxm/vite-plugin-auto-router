import { describe, expect, it } from 'vitest'
import {
  resolveTarget,
  type RouteTargetLike
} from '../../../preset-react/src/resolve-target'

const META = {
  paths: ['/', '/about', '/order/[id]', '/user/[id]/[uid]'],
  patterns: {
    '/': {},
    '/about': {},
    '/order/[id]': { id: 'string' },
    '/user/[id]/[uid]': { id: 'string', uid: 'string' }
  },
  names: {
    '/': '/',
    '/about': '/about',
    '/order/[id]': '/order/[id]',
    orderDetail: '/order/[id]',
    '/user/[id]/[uid]': '/user/[id]/[uid]'
  }
}

const resolve = (to: RouteTargetLike) => resolveTarget(to, META)

describe('resolveTarget', () => {
  it('字符串原样透传', () => {
    expect(resolve('/about')).toBe('/about')
    expect(resolve('/dynamic/42')).toBe('/dynamic/42')
  })

  it('react-router 原生对象原样透传', () => {
    const native = { pathname: '/about', search: '?a=1', hash: '#top' }
    expect(resolve(native)).toBe(native)
  })

  it('只含 search / hash 的对象同样透传', () => {
    const partial = { search: '?a=1' }
    expect(resolve(partial)).toBe(partial)
  })

  it('按 path 替换动态段并 URL 编码', () => {
    expect(resolve({ path: '/order/[id]', params: { id: 'a b/c' } })).toBe(
      '/order/a%20b%2Fc'
    )
  })

  it('多个动态段按出现顺序替换', () => {
    expect(
      resolve({
        path: '/user/[id]/[uid]',
        params: { id: '1', uid: '2' }
      })
    ).toBe('/user/1/2')
  })

  it('按 name 查到路径模式后替换', () => {
    expect(resolve({ name: 'orderDetail', params: { id: 42 } })).toBe(
      '/order/42'
    )
  })

  it('无动态段时 params 可省略', () => {
    expect(resolve({ name: '/about' })).toBe('/about')
    expect(resolve({ path: '/about' })).toBe('/about')
  })

  it('拼接 query 并跳过 null / undefined', () => {
    expect(
      resolve({
        path: '/order/[id]',
        params: { id: 1 },
        query: { a: 'x', b: 2, c: true, skip: null, missing: undefined }
      })
    ).toBe('/order/1?a=x&b=2&c=true')
  })

  it('hash 缺省不添加，重复 # 不叠加', () => {
    expect(resolve({ path: '/about', hash: 'top' })).toBe('/about#top')
    expect(resolve({ path: '/about', hash: '#top' })).toBe('/about#top')
  })

  it('缺少动态参数时抛错', () => {
    expect(() =>
      resolve({ path: '/order/[id]', params: {} } as RouteTargetLike)
    ).toThrow(/Missing param "id"/)
  })

  it('未知路由名抛错', () => {
    expect(() =>
      resolve({ name: 'nope' } as unknown as RouteTargetLike)
    ).toThrow(/Unknown route name "nope"/)
  })
})
