import { describe, expect, it } from 'vitest'
import {
  resolveTarget,
  type RouteTargetLike
} from '../../../preset-vue/src/resolve-target'

const META = {
  paths: ['/', '/about', '/user/[userId]'],
  patterns: {
    '/': {},
    '/about': {},
    '/user/[userId]': { userId: 'string' }
  },
  names: {
    '/': '/',
    '/about': '/about',
    '/user/[userId]': '/user/[userId]',
    userDetail: '/user/[userId]'
  }
}

const resolve = (to: RouteTargetLike) => resolveTarget(to, META)

describe('resolveTarget (vue)', () => {
  it('字符串原样透传', () => {
    expect(resolve('/about')).toBe('/about')
    expect(resolve('/user/42')).toBe('/user/42')
  })

  it('原生路径对象原样透传', () => {
    const native = { path: '/user/42', query: { a: '1' }, hash: '#top' }
    expect(resolve(native)).toBe(native)
  })

  it('显式 name 原样透传，保留 vue-router 的原生解析', () => {
    const explicit = { name: 'userDetail', params: { userId: '42' } }
    expect(resolve(explicit)).toBe(explicit)
  })

  it('未知 name 交给 vue-router 报错，不在本层拦截', () => {
    const unknown = { name: 'nope' }
    expect(resolve(unknown)).toBe(unknown)
  })

  it('`[id]` 路径模式替换成具体值并 URL 编码', () => {
    expect(
      resolve({ path: '/user/[userId]', params: { userId: 'a b/c' } })
    ).toEqual({ path: '/user/a%20b%2Fc' })
  })

  it('保留 query / hash / replace 等原生字段', () => {
    expect(
      resolve({
        path: '/user/[userId]',
        params: { userId: 42 },
        query: { tab: 'posts' },
        hash: '#bio',
        replace: true
      })
    ).toEqual({
      path: '/user/42',
      query: { tab: 'posts' },
      hash: '#bio',
      replace: true
    })
  })

  it('派生名换算成具体路径（运行时没有该 name 字段）', () => {
    expect(
      resolve({ name: '/user/[userId]', params: { userId: '7' } })
    ).toEqual({ path: '/user/7' })
    expect(resolve({ name: '/' })).toEqual({ path: '/' })
  })

  it('缺参数时抛错', () => {
    expect(() =>
      resolve({ path: '/user/[userId]', params: {} } as RouteTargetLike)
    ).toThrow(/Missing param "userId"/)
  })
})
