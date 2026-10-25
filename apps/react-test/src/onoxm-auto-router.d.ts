// 该文件由 @onoxm/auto-router-preset-react 生成，请勿手动修改。
declare module '@onoxm/auto-router-preset-react' {
  interface RouteRegistry {
    paths:
      | '/'
      | '/ab'
      | '/ab/b'
      | '/ab/c'
      | '/lib'
      | `/lib/${string}`
      | '/test'
      | '/user'
      | `/user/${string}`
      | `/user/${string}/${string}`
      | '/about1'
      | '/about1/content'
      | '/pricing'
    patterns: {
      '/': {}
      '/ab': {}
      '/ab/b': {}
      '/ab/c': {}
      '/lib': {}
      '/lib/[id]': { id: string }
      '/test': {}
      '/user': {}
      '/user/[id]': { id: string }
      '/user/[id]/[uid]': { id: string; uid: string }
      '/about1': {}
      '/about1/content': {}
      '/pricing': {}
    }
    names:
      | '/'
      | '/ab'
      | '/ab/b'
      | '/ab/c'
      | '/lib'
      | 'libDetail'
      | '/test'
      | '/user'
      | '/user/[id]'
      | '/user/[id]/[uid]'
      | '/about1'
      | '/about1/content'
      | '/pricing'
  }
}

export {}
