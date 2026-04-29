export const createRoutesLazyTemplate = (
  pagesDir: string,
  useTs: boolean,
  keepHome: boolean,
  keepRoot: boolean
) => {
  return `

${
  keepHome && keepRoot
    ? ''
    : `const PATH_REPLACEMENTS${useTs ? ': Record<string, string>' : ''} = {
${
  !keepHome && !keepRoot
    ? `  '/home': '/',
  '/__root__': '/'`
    : keepHome
      ? "'/__root__': '/'"
      : "'/home': '/'"
}
}

`
}const cachedLazyComponents${
    useTs
      ? `: Record<
  string,
  LazyExoticComponent<ComponentType<unknown>>
>`
      : ''
  } = {}

const getConfigFileName = ${useTs ? '(pagePath: string): string' : '(pagePath)'} => {
  if (pagePath.endsWith('.${useTs ? 'tsx' : 'jsx'}')) {
    return pagePath.slice(0, -4) + '.config.${useTs ? 'ts' : 'js'}'
  }
  return pagePath.replace('index.${useTs ? 'ts' : 'js'}', 'index.config.${useTs ? 'ts' : 'js'}')
}

const formatPageModule = (${
    useTs
      ? `
  pagesComponent: Record<string, ComponentType<unknown>>,
  pagesModule: Record<string, PageConfig>
`
      : 'pagesComponent, pagesModule'
  })${useTs ? ': [string, PageConfig][]' : ''} => {
  return Object.keys(pagesComponent).map(page => {
    const configKey = getConfigFileName(page)
    return [configKey, pagesModule[configKey] || {}]
  })
}

const normalizePath = ${useTs ? '(pathStr: string): string' : '(pathStr)'} => {
${
  keepHome && keepRoot
    ? ''
    : `  if (PATH_REPLACEMENTS[pathStr]) {
    return PATH_REPLACEMENTS[pathStr]
  }

`
}  const lowerPath = pathStr.toLowerCase()
  if (lowerPath === '/notfound' || pathStr === '/404') {
    return '/*'
  }

  return pathStr
}

const getBasename = ${useTs ? '(filePath: string, ext?: string): string' : '(filePath, ext)'} => {
  const parts = filePath.split('/')
  const lastPart = parts[parts.length - 1]
  if (ext && lastPart.endsWith(ext)) {
    return lastPart.slice(0, -ext.length)
  }
  return lastPart
}

const getDirname = ${useTs ? '(filePath: string): string' : '(filePath)'} => {
  const parts = filePath.split('/')
  parts.pop()
  return parts.join('/')
}

const getCompPathFromConfig = ${useTs ? '(configPath: string): string' : '(configPath)'} => {
  if (configPath.endsWith('.config.${useTs ? 'ts' : 'js'}')) {
    const fileName = getBasename(configPath, '.config.${useTs ? 'ts' : 'js'}')
    if (fileName === 'index') {
      return configPath.replace('index.config.${useTs ? 'ts' : 'js'}', 'index.${useTs ? 'tsx' : 'jsx'}')
    }
    return configPath.slice(0, -10) + '.${useTs ? 'tsx' : 'jsx'}'
  }
  return configPath.replace('index.config.${useTs ? 'ts' : 'js'}', 'index.${useTs ? 'tsx' : 'jsx'}')
}

const getRawPathFromConfig = ${useTs ? '(configPath: string): string' : '(configPath)'} => {
  if (configPath.endsWith('.config.${useTs ? 'ts' : 'js'}')) {
    const fileName = getBasename(configPath, '.config.${useTs ? 'ts' : 'js'}')
    const dirPath = getDirname(configPath).replace('/${pagesDir}', '')
    if (fileName === 'index') {
      return dirPath || '/'
    }
    return dirPath ? dirPath + '/' + fileName : '/' + fileName
  }
  return (
    configPath.replace('/${pagesDir}', '').replace('/index.config.${useTs ? 'ts' : 'js'}', '') || '/'
  )
}

const getFileDefault = ${useTs ? '(modules: Record<string, { default: unknown }>)' : '(modules)'} => {
  const result${useTs ? ': Record<string, unknown>' : ''} = {}

  for (const [path, module] of Object.entries(modules)) {
    if ('default' in module) {
      result[path] = module.default
    }
  }

  return result
}

const filterUnComponent = ${useTs ? `(pagesComponent: PagesComponentType)` : '(pagesComponent)'} => {
  const result${useTs ? ': PagesComponentType' : ''} = {}

  for (const key of Object.keys(pagesComponent)) {
    if (!key.includes('.config.${useTs ? 'tsx' : 'jsx'}')) {
      result[key] = pagesComponent[key]
    }
  }

  return result
}

const LazyComponent = ({
  Element
}${
    useTs
      ? `: {
  Element: LazyExoticComponent<ComponentType<unknown>>
}`
      : ''
  }) => {
  return (
    <Suspense>
      <Element />
    </Suspense>
  )
}

const createBaseRoutes = () => {
  const pagesComponent = filterUnComponent({
    ...import.meta.glob('/${pagesDir}/**/*.${useTs ? 'tsx' : 'jsx'}')${useTs ? ' as PagesComponentType' : ''}
  })

  const pagesString = getFileDefault({
    ...import.meta.glob('/${pagesDir}/**/*.${useTs ? 'tsx' : 'jsx'}', {
      eager: true
    })
  })${useTs ? ' as Record<string, ComponentType<unknown>>' : ''}

  const pagesModule = getFileDefault({
    ...import.meta.glob('/${pagesDir}/**/*.config.${useTs ? 'ts' : 'js'}', {
      eager: true
    })
  })${useTs ? ' as Record<string, PageConfig>' : ''}

  const result${useTs ? `: ${keepRoot ? 'MyRouteObject' : '(MyRouteObject & { isRoot?: boolean })'}[]` : ''} = []

  for (const [pagePath, page] of formatPageModule(pagesString, pagesModule)) {
    const compPath = getCompPathFromConfig(pagePath)

    if (!pagesComponent[compPath]) continue

    const rawPath = getRawPathFromConfig(pagePath) || '/'
    const processedPath = replaceBracketsWithColon(rawPath)
    const routePath = normalizePath(processedPath)

    let Component${useTs ? ": MyRouteObject['element']" : ''}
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
          ${
            keepRoot
              ? ''
              : `isRoot: processedPath === '/__root__',
            `
          }element: Component
        },
        (replacePath && { replacePath }) || {}
      )
    )
  }

  return result
}`
}
