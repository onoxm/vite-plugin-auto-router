import type { RouteRecordRaw } from 'vue-router'
import type { PageConfig, PageStringType } from './types'

const createPageString = (pagesString: PageStringType) => {
  const result: PageStringType = {}

  for (const [key, value] of Object.entries(pagesString)) {
    const newKey = key.includes('index.vue')
      ? key.replace('index.vue', 'index.ts')
      : key
    result[newKey] = value
  }

  return result
}

const formatPageModule = (
  pagesString: PageStringType,
  pagesModule: Record<string, PageConfig>
): [string, PageConfig][] => {
  return Object.keys(pagesString).map(page => {
    const newPage = page.replace('index.ts', 'page.ts')
    return pagesModule[newPage]
      ? [newPage, pagesModule[newPage]]
      : [newPage, {}]
  })
}

export const createRoutes = () => {
  const pagesString = createPageString({
    ...import.meta.glob('/src/views/**/index.ts'),
    ...import.meta.glob('/src/views/**/index.vue'),
    ...import.meta.glob('/src/views/*.vue')
  } as PageStringType)

  const pagesModule: Record<string, PageConfig> = import.meta.glob(
    '/src/views/**/page.ts',
    {
      eager: true,
      import: 'default'
    }
  )

  return formatPageModule(pagesString, pagesModule).map(([path, content]) => {
    const compPath = path.replace('page.ts', 'index.ts')

    path =
      path
        .replace('/src/views', '')
        .replace('/page.ts', '')
        .replace('/index.ts', '')
        .toLocaleLowerCase() || '/'

    if (path === '/home') path = '/'

    const name = path.split('/').filter(Boolean).join('-') || 'index'

    return {
      path,
      name,
      component: pagesString[compPath],
      ...content!
    }
  }) as RouteRecordRaw[]
}
