import { replaceBracketsWithColon } from '../utils'
import type { MyRouteObject, PageConfig } from './types'

const PATH_REPLACEMENTS: Record<string, string> = {
  '/home': '/',
  '/__root__': '/'
}

const getConfigFileName = (pagePath: string, useTs: boolean): string => {
  if (pagePath.endsWith(useTs ? '.tsx' : '.jsx')) {
    return pagePath.slice(0, -4) + `.config.${useTs ? 'ts' : 'js'}`
  }
  return pagePath.replace(
    `index.${useTs ? 'ts' : 'js'}`,
    `index.config.${useTs ? 'ts' : 'js'}`
  )
}

const formatPageModule = (
  pagesString: Record<string, string>,
  pagesModule: Record<string, PageConfig>,
  useTs: boolean
): [string, PageConfig][] => {
  return Object.keys(pagesString).map(page => {
    const configKey = getConfigFileName(page, useTs)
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

const checkKeepSpecialPath = (
  pathStr: string,
  keepHome: boolean,
  keepRoot: boolean
) => {
  if (keepHome && pathStr === '/home') return '/home'
  if (keepRoot && pathStr === '/__root__') return '/__root__'

  return PATH_REPLACEMENTS[pathStr]
}

const normalizePath = (
  pathStr: string,
  keepHome: boolean,
  keepRoot: boolean
): string => {
  const normalized = checkKeepSpecialPath(pathStr, keepHome, keepRoot)
  if (normalized) return normalized

  const lowerPath = pathStr.toLowerCase()
  if (lowerPath === '/notfound' || pathStr === '/404') return '/*'

  return pathStr
}

const getCompPathFromConfig = (configPath: string, useTs: boolean): string => {
  if (configPath.endsWith(`.config.${useTs ? 'ts' : 'js'}`)) {
    const fileName = getBasename(configPath, `.config.${useTs ? 'ts' : 'js'}`)
    if (fileName === 'index') {
      return configPath.replace(
        `index.config.${useTs ? 'ts' : 'js'}`,
        `index.${useTs ? 'ts' : 'js'}`
      )
    }
    return configPath.slice(0, -10) + `.${useTs ? 'tsx' : 'jsx'}`
  }
  return configPath.replace(
    `index.config.${useTs ? 'ts' : 'js'}`,
    `index.${useTs ? 'ts' : 'js'}`
  )
}

const getRawPathFromConfig = (
  configPath: string,
  pagesDir: string,
  useTs: boolean
): string => {
  if (configPath.endsWith(`.config.${useTs ? 'ts' : 'js'}`)) {
    const fileName = getBasename(configPath, `.config.${useTs ? 'ts' : 'js'}`)
    const dirPath = getDirname(configPath).replace(pagesDir, '')
    if (fileName === 'index') {
      return dirPath || '/'
    }
    return dirPath ? `${dirPath}/${fileName}` : `/${fileName}`
  }
  return (
    configPath
      .replace(pagesDir, '')
      .replace(`/index.config.${useTs ? 'ts' : 'js'}`, '') || '/'
  )
}

export const createBaseRoutes = async (
  pagesComponent: Record<string, string>,
  pagesConfig: Record<string, PageConfig>,
  pagesDir: string,
  useTs: boolean,
  keepHome: boolean,
  keepRoot: boolean
) => {
  const result: (MyRouteObject & { isRoot?: boolean })[] = []

  for (const [pagePath, page] of formatPageModule(
    pagesComponent,
    pagesConfig,
    useTs
  )) {
    const compPath = getCompPathFromConfig(pagePath, useTs)

    if (!pagesComponent[compPath]) continue

    const rawPath = getRawPathFromConfig(pagePath, `/${pagesDir}`, useTs) || '/'
    const processedPath = replaceBracketsWithColon(rawPath, useTs, 'react')
    const routePath = normalizePath(processedPath, keepHome, keepRoot)

    const { path: replacePath, ...rest } = page

    result.push(
      Object.assign(
        {
          ...rest,
          path: routePath,
          type: page?.type,
          isRoot: keepRoot ? false : processedPath === '/__root__',
          element: pagesComponent[compPath]
        },
        replacePath
          ? {
              replacePath
            }
          : {}
      )
    )
  }

  return result
}
