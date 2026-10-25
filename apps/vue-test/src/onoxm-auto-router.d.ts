// 该文件由 @onoxm/auto-router-preset-vue 生成，请勿手动修改。
import type { RouteRecordInfo } from 'vue-router'

export interface RouteNamedMap {
  home: RouteRecordInfo<'home', '/', Record<never, never>, Record<never, never>>
  '/a': RouteRecordInfo<'/a', '/a', Record<never, never>, Record<never, never>>
  '/a/ba': RouteRecordInfo<
    '/a/ba',
    '/a/ba',
    Record<never, never>,
    Record<never, never>
  >
  '/a/ba/c': RouteRecordInfo<
    '/a/ba/c',
    '/a/ba/c',
    Record<never, never>,
    Record<never, never>
  >
  '/user': RouteRecordInfo<
    '/user',
    '/user',
    Record<never, never>,
    Record<never, never>
  >
  '/user/[userId]': RouteRecordInfo<
    '/user/[userId]',
    '/user/:userId',
    { userId: string | number },
    { userId: string }
  >
  '/about1': RouteRecordInfo<
    '/about1',
    '/about1',
    Record<never, never>,
    Record<never, never>
  >
  '/about1/content': RouteRecordInfo<
    '/about1/content',
    '/about1/content',
    Record<never, never>,
    Record<never, never>
  >
  '/pricing': RouteRecordInfo<
    '/pricing',
    '/pricing',
    Record<never, never>,
    Record<never, never>
  >
}

declare module 'vue-router' {
  interface TypesConfig {
    RouteNamedMap: RouteNamedMap
  }
}

declare module '@onoxm/auto-router-preset-vue' {
  interface RouteRegistry {
    paths:
      | '/'
      | '/a'
      | '/a/ba'
      | '/a/ba/c'
      | '/user'
      | `/user/${string}`
      | '/about1'
      | '/about1/content'
      | '/pricing'
    patterns: {
      '/': {}
      '/a': {}
      '/a/ba': {}
      '/a/ba/c': {}
      '/user': {}
      '/user/[userId]': { userId: string }
      '/about1': {}
      '/about1/content': {}
      '/pricing': {}
    }
    names:
      | 'home'
      | '/a'
      | '/a/ba'
      | '/a/ba/c'
      | '/user'
      | '/user/[userId]'
      | '/about1'
      | '/about1/content'
      | '/pricing'
  }
}

export {}
