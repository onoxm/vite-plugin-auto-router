import {
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent
} from 'react'
import type { MyRouteObject, PageConfig } from './types'
import { replaceBracketsWithColon } from './utils'

type PagesComponentType = Record<
  string,
  () => Promise<{ default: ComponentType<unknown> }>
>

const PATH_REPLACEMENTS: Record<string, string> = {
  '/home': '/',
  '/__root__': '/'
}

const cachedLazyComponents: Record<
  string,
  LazyExoticComponent<ComponentType<unknown>>
> = {}

const getConfigFileName = (pagePath: string): string => {
  if (pagePath.endsWith('.tsx')) {
    return pagePath.slice(0, -4) + '.config.ts'
  }
  return pagePath.replace('index.ts', 'index.config.ts')
}

const formatPageModule = (
  pagesComponent: Record<string, ComponentType<unknown>>,
  pagesModule: Record<string, PageConfig>
): [string, PageConfig][] => {
  return Object.keys(pagesComponent).map(page => {
    const configKey = getConfigFileName(page)
    return [configKey, pagesModule[configKey] || {}]
  })
}

const normalizePath = (pathStr: string): string => {
  if (PATH_REPLACEMENTS[pathStr]) {
    return PATH_REPLACEMENTS[pathStr]
  }

  const lowerPath = pathStr.toLowerCase()
  if (lowerPath === '/notfound' || pathStr === '/404') {
    return '/*'
  }

  return pathStr
}

const getBasename = (filePath: string, ext?: string): string => {
  const parts = filePath.split('/')
  const lastPart = parts[parts.length - 1]
  if (ext && lastPart.endsWith(ext)) {
    return lastPart.slice(0, -ext.length)
  }
  return lastPart
}

const getDirname = (filePath: string): string => {
  const parts = filePath.split('/')
  parts.pop()
  return parts.join('/')
}

const getCompPathFromConfig = (configPath: string): string => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    if (fileName === 'index') {
      return configPath.replace('index.config.ts', 'index.tsx')
    }
    return configPath.slice(0, -10) + '.tsx'
  }
  return configPath.replace('index.config.ts', 'index.tsx')
}

const getRawPathFromConfig = (configPath: string): string => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    const dirPath = getDirname(configPath).replace('/src/pages', '')
    if (fileName === 'index') {
      return dirPath || '/'
    }
    return dirPath ? dirPath + '/' + fileName : '/' + fileName
  }
  return (
    configPath.replace('/src/pages', '').replace('/index.config.ts', '') || '/'
  )
}

const getFileDefault = (modules: Record<string, { default: unknown }>) => {
  const result: Record<string, unknown> = {}

  for (const [path, module] of Object.entries(modules)) {
    if ('default' in module) {
      result[path] = module.default
    }
  }

  return result
}

const filterUnComponent = (pageComponent: PagesComponentType) => {
  const result: PagesComponentType = {}

  for (const key of Object.keys(pageComponent)) {
    if (!key.includes('.config.tsx')) {
      result[key] = pageComponent[key]
    }
  }

  return result
}

const LazyComponent = ({
  Element
}: {
  Element: LazyExoticComponent<ComponentType<unknown>>
}) => {
  return (
    <Suspense>
      <Element />
    </Suspense>
  )
}

export const createBaseRoutes = () => {
  const pagesComponent = filterUnComponent({
    ...(import.meta.glob('/src/pages/**/*.tsx') as PagesComponentType)
  })

  const pageString = getFileDefault({
    ...import.meta.glob('/src/pages/**/*.tsx', {
      eager: true
    })
  }) as Record<string, ComponentType<unknown>>

  const pagesModule = getFileDefault({
    ...import.meta.glob('/src/pages/**/*.config.ts', {
      eager: true
    })
  }) as Record<string, PageConfig>

  const result: (MyRouteObject & { isRoot?: boolean })[] = []

  for (const [pagePath, page] of formatPageModule(pageString, pagesModule)) {
    const compPath = getCompPathFromConfig(pagePath)

    if (!pagesComponent[compPath]) continue

    const rawPath = getRawPathFromConfig(pagePath) || '/'
    const processedPath = replaceBracketsWithColon(rawPath)
    const routePath = normalizePath(processedPath)

    let Component: MyRouteObject['element']
    if (!cachedLazyComponents[compPath]) {
      cachedLazyComponents[compPath] = lazy(pagesComponent[compPath])
    }

    Component = <LazyComponent Element={cachedLazyComponents[compPath]} />

    const { path: replacePath, ...rest } = page

    result.push(
      Object.assign(
        {
          ...rest,
          path: routePath,
          type: page?.type,
          isRoot: processedPath === '/__root__',
          element: Component
        },
        replacePath ? { replacePath } : {}
      )
    )
  }

  return result
}
