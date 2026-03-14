import { replaceBracketsWithColon } from '../utils'
import type { MyRouteObject, PageConfig } from './types'

const PATH_REPLACEMENTS: Record<string, string> = {
  '/home': '/',
  '/root': '/'
}

const getConfigFileName = (pagePath: string): string => {
  if (pagePath.endsWith('.tsx')) {
    return pagePath.slice(0, -4) + '.config.ts'
  }
  return pagePath.replace('index.ts', 'index.config.ts')
}

const formatPageModule = (
  pagesString: Record<string, string>,
  pagesModule: Record<string, PageConfig>
): [string, PageConfig][] => {
  return Object.keys(pagesString).map(page => {
    const configKey = getConfigFileName(page)
    return [configKey, pagesModule[configKey] || {}]
  })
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

const normalizePath = (pathStr: string): string => {
  const normalized = PATH_REPLACEMENTS[pathStr]
  if (normalized) return normalized

  const lowerPath = pathStr.toLowerCase()
  if (lowerPath === '/notfound' || pathStr === '/404') return '/*'

  return pathStr
}

const getCompPathFromConfig = (configPath: string): string => {
  if (configPath.endsWith('.config.ts')) {
    const fileName = getBasename(configPath, '.config.ts')
    if (fileName === 'index') {
      return configPath.replace('index.config.ts', 'index.ts')
    }
    return configPath.slice(0, -10) + '.tsx'
  }
  return configPath.replace('index.config.ts', 'index.ts')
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

export const createBaseRoutes = async (
  pagesString: Record<string, string>,
  pagesModule: Record<string, PageConfig>
) => {
  const result: (MyRouteObject & { isRoot?: boolean })[] = []

  for (const [pagePath, page] of formatPageModule(pagesString, pagesModule)) {
    const compPath = getCompPathFromConfig(pagePath)

    if (!pagesString[compPath]) continue

    const rawPath = page?.path || getRawPathFromConfig(pagePath) || '/'
    const processedPath = replaceBracketsWithColon(rawPath)
    const routePath = normalizePath(processedPath)

    result.push({
      ...page,
      path: routePath,
      type: page?.type,
      isRoot: processedPath === '/root',
      element: pagesString[compPath]
    })
  }

  return result
}
