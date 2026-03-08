import { removeCustomTagFunctionFromJSXAll } from '../utils'
import type { CachedRoute } from './types'

export const generateImportList = (
  lazy: boolean,
  cachedRoutes: Map<string, CachedRoute>
): string[] => {
  if (lazy) return ["import { lazy, Suspense } from 'react'"]

  const result: string[] = []
  for (const route of cachedRoutes.values()) {
    result.push(getFormatComponentInfo(route.componentName, route.path).import)
  }
  return result
}

export const generateComponentList = (
  lazy: boolean,
  cachedRoutes: Map<string, CachedRoute>
): string[] => {
  if (!lazy) return []

  const result: string[] = []
  for (const route of cachedRoutes.values()) {
    result.push(getFormatComponentInfo(route.componentName, route.path).lazy)
  }
  return result
}

interface ComponentInfo {
  import: string
  component: string
  lazy: string
  lazyComponent: string
}

const getFormatComponentInfo = (
  componentName: string,
  relativePath: string
): ComponentInfo => {
  return {
    import: `import ${componentName} from './${relativePath}'`,
    component: `<start><${componentName} /></end>`,
    lazy: `const ${componentName} = lazy(() => import('${relativePath}'))`,
    lazyComponent: `<start><Suspense><${componentName} /></Suspense></end>`
  }
}

export const formatTemplate = (
  temp: string,
  cachedRoutes: Map<string, CachedRoute>,
  cachedFunctions: Map<string, string>,
  lazy: boolean
): string => {
  let result = temp

  for (const [key, value] of cachedRoutes) {
    const info = getFormatComponentInfo(value.componentName, value.path)
    result = result.replace(key, lazy ? info.lazyComponent : info.component)
  }

  for (const [key, value] of cachedFunctions) {
    result = result.replace(key, value)
  }

  return removeCustomTagFunctionFromJSXAll(result)
}
