import type { ComponentType } from 'react'
import type { MyRouteObject, PageConfig, PagesComponentType } from './types'
import { replaceBracketsWithColon } from './utils'

const PATH_REPLACEMENTS: Record<string, string> = {
  '/home': '/',
  '/__root__': '/'
}

const getConfigFileName = (pagePath: string): string => {
  if (pagePath.endsWith('.tsx')) {
    return pagePath.slice(0, -4) + '.config.ts'
  }
  return pagePath.replace('index.ts', 'index.config.ts')
}

const formatPageModule = (
  pagesString: PagesComponentType,
  pagesModule: Record<string, PageConfig>
): [string, PageConfig][] => {
  return Object.keys(pagesString).map(page => {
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
    return dirPath ? `${dirPath}/${fileName}` : `/${fileName}`
  }
  return (
    configPath.replace('/src/pages', '').replace('/index.config.ts', '') || '/'
  )
}

const getFileDefault = (modules: Record<string, { default: unknown }>) => {
  const result: PagesComponentType | Record<string, PageConfig> = {}

  for (const [path, module] of Object.entries(modules)) {
    if ('default' in module) {
      result[path] = module.default as ComponentType<unknown> | PageConfig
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

export const createBaseRoutes = () => {
  const pagesComponent = filterUnComponent(
    getFileDefault({
      ...import.meta.glob('/src/pages/**/*.tsx', { eager: true })
    }) as PagesComponentType
  )

  const pagesModule = getFileDefault({
    ...import.meta.glob('/src/pages/**/*.config.ts', {
      eager: true
    })
  }) as Record<string, PageConfig>

  const result: (MyRouteObject & { isRoot?: boolean })[] = []

  for (const [pagePath, page] of formatPageModule(
    pagesComponent,
    pagesModule
  )) {
    const compPath = getCompPathFromConfig(pagePath)

    if (!pagesComponent[compPath]) continue

    const rawPath = getRawPathFromConfig(pagePath) || '/'
    const processedPath = replaceBracketsWithColon(rawPath)
    const routePath = normalizePath(processedPath)

    const Component = pagesComponent[compPath]

    const { path: replacePath, ...rest } = page

    result.push(
      Object.assign(
        {
          ...rest,
          path: routePath,
          type: page?.type,
          isRoot: processedPath === '/__root__',
          element: <Component />
        },
        replacePath ? { replacePath } : {}
      )
    )
  }

  return result
}
