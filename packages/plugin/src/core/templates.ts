/**
 * 路由文件代码模板
 * @description 集中管理生成路由文件时使用的所有模板字符串常量
 */

import { stringifyWithCode, toRelativeSpecifier } from '../utils'
import type { CachedRoute, ConfigImport } from './scanner'

// ============================================================
// 代码片段模板 - 类型定义 & 工具函数
// ============================================================

export const REACT_PAGE_CONFIG_TYPE = `type PageConfig = Partial<
  Omit<RouteObject, 'Component' | 'element' | 'children' | 'lazy'> & {
    type?: 'single' | 'wrap'
  }
>`

export const REACT_DEFINE_CONFIG = `export const defineConfig = (config: PageConfig) => config`

export const VUE_PAGE_CONFIG_TYPE = `type PageConfig = Partial<
  Omit<RouteRecordRaw, 'component' | 'children'> & {
    type?: 'single' | 'wrap'
  }
>`

export const VUE_DEFINE_CONFIG = `export const defineConfig = (config: PageConfig) => config`

// ============================================================
// 组件信息模板 - 用于生成 import 语句和组件占位符
// ============================================================

export interface ComponentInfoTemplates {
  import: string
  component: string
  lazy?: string
  lazyComponent?: string
}

export const getReactComponentInfoTemplates = (
  componentName: string,
  relativePath: string
): ComponentInfoTemplates => {
  const specifier = toRelativeSpecifier(relativePath)
  return {
    import: `import ${componentName} from '${specifier}'`,
    component: `<${componentName} />`,
    lazy: `const ${componentName} = lazy(() => import('${specifier}'))`,
    lazyComponent: `<Suspense><${componentName} /></Suspense>`
  }
}

export const getVueComponentInfoTemplates = (
  componentName: string,
  relativePath: string
): ComponentInfoTemplates => {
  const specifier = toRelativeSpecifier(relativePath)
  return {
    import: `import ${componentName} from '${specifier}'`,
    component: `${componentName}`,
    lazyComponent: `() => import('${specifier}')`
  }
}

// ============================================================
// import 语句生成
// ============================================================

export const generateReactImportList = (
  lazy: boolean,
  cachedRoutes: Map<string, CachedRoute>
): string[] => {
  if (lazy) {
    // 全局 lazy: true → 使用 React.lazy + Suspense
    // 但 router lazy 模式的路由不需要 React.lazy，跳过
    const hasReactLazyRoutes = Array.from(cachedRoutes.values()).some(
      r => r.lazyMode !== 'router'
    )
    return hasReactLazyRoutes ? ["import { lazy, Suspense } from 'react'"] : []
  }

  // 全局 lazy: false → 同步 import，跳过 router lazy 路由
  return Array.from(cachedRoutes.values(), route =>
    route.lazyMode === 'router'
      ? null
      : getReactComponentInfoTemplates(route.componentName, route.path).import
  ).filter((s): s is string => s !== null)
}

export const generateReactComponentList = (
  lazy: boolean,
  cachedRoutes: Map<string, CachedRoute>
): string[] => {
  if (!lazy) return []

  // 全局 lazy: true → 生成 const X = lazy(...)，跳过 router lazy 路由
  return Array.from(cachedRoutes.values(), route =>
    route.lazyMode === 'router'
      ? null
      : getReactComponentInfoTemplates(route.componentName, route.path).lazy!
  ).filter((s): s is string => s !== null)
}

export const generateVueImportList = (
  lazy: boolean,
  cachedRoutes: Map<string, CachedRoute>
): string[] => {
  if (lazy) return []

  return Array.from(
    cachedRoutes.values(),
    route =>
      getVueComponentInfoTemplates(route.componentName, route.path).import
  )
}

// ============================================================
// 完整路由文件模板生成
// ============================================================

export interface GenerateTemplateParams {
  routes: unknown[]
  importList: string[]
  componentList: string[]
  isTs: boolean
  lazy: boolean
  // 已去重的 import 映射：key = `${source}:${kind}:${name}`
  configImports?: Map<string, ConfigImport>
  // 收集的顶层函数/变量定义，用于注入到生成的路由文件中
  topLevelDefs?: string[]
}

export function renderConfigImports(
  configImports: NonNullable<GenerateTemplateParams['configImports']>
): string[] {
  // 按 source 分组，避免同一个 source 生成多个 import 语句
  // Map 已经确保了去重，这里只需分组和格式化
  const bySource: Record<string, ConfigImport[]> = {}
  for (const imp of configImports.values()) {
    if (!bySource[imp.source]) bySource[imp.source] = []
    bySource[imp.source].push(imp)
  }
  const result: string[] = []
  for (const source of Object.keys(bySource)) {
    const items = bySource[source]
    const defaultName = items.find(i => i.kind === 'default')?.name
    const namedItems = items.filter(i => i.kind === 'named')
    const namespaceItems = items.filter(i => i.kind === 'namespace')
    for (const ns of namespaceItems) {
      result.push(`import * as ${ns.name} from '${source}'`)
    }
    if (defaultName && namedItems.length > 0) {
      const namedPart = namedItems
        .map(i =>
          i.exported && i.exported !== i.name
            ? `${i.exported} as ${i.name}`
            : i.name
        )
        .join(', ')
      result.push(`import ${defaultName}, { ${namedPart} } from '${source}'`)
    } else if (defaultName) {
      result.push(`import ${defaultName} from '${source}'`)
    } else if (namedItems.length > 0) {
      const namedPart = namedItems
        .map(i =>
          i.exported && i.exported !== i.name
            ? `${i.exported} as ${i.name}`
            : i.name
        )
        .join(', ')
      result.push(`import { ${namedPart} } from '${source}'`)
    }
  }
  return result
}

interface TemplateFrameworkConfig {
  routeTypeName: string
  routeTypeSource: string
  pageConfigType: string
  defineConfig: string
  routesTypeAnnotation: string
  hasComponentList: boolean
  shouldOutputImports: (lazy: boolean) => boolean
}

const REACT_TEMPLATE_CONFIG: TemplateFrameworkConfig = {
  routeTypeName: 'RouteObject',
  routeTypeSource: 'react-router',
  pageConfigType: REACT_PAGE_CONFIG_TYPE,
  defineConfig: REACT_DEFINE_CONFIG,
  routesTypeAnnotation: ': RouteObject[]',
  hasComponentList: true,
  shouldOutputImports: () => true
}

const VUE_TEMPLATE_CONFIG: TemplateFrameworkConfig = {
  routeTypeName: 'RouteRecordRaw',
  routeTypeSource: 'vue-router',
  pageConfigType: VUE_PAGE_CONFIG_TYPE,
  defineConfig: VUE_DEFINE_CONFIG,
  routesTypeAnnotation: ': RouteRecordRaw[]',
  hasComponentList: false,
  shouldOutputImports: lazy => !lazy
}

function generateTemplate(
  params: GenerateTemplateParams,
  config: TemplateFrameworkConfig
): string {
  const {
    routes = [],
    importList = [],
    componentList = [],
    isTs = true,
    lazy = false,
    configImports,
    topLevelDefs
  } = params
  const lines: string[] = []

  lines.push('// Auto-generated by onoxm-auto-router')

  if (isTs) {
    lines.push(
      `import type { ${config.routeTypeName} } from '${config.routeTypeSource}'`
    )
  }

  if (config.shouldOutputImports(lazy)) {
    for (const imp of importList) {
      lines.push(imp)
    }
  }

  if (configImports && configImports.size > 0) {
    for (const imp of renderConfigImports(configImports)) {
      lines.push(imp)
    }
  }

  if (isTs) {
    lines.push('')
    lines.push(config.pageConfigType)
    lines.push('')
    lines.push(config.defineConfig)
  }

  if (topLevelDefs && topLevelDefs.length > 0) {
    lines.push('')
    for (const defKey of topLevelDefs) {
      lines.push(defKey)
    }
  }

  if (config.hasComponentList && componentList.length > 0) {
    lines.push('')
    for (const comp of componentList) {
      lines.push(comp)
    }
  }

  const routesType = isTs ? config.routesTypeAnnotation : ''
  lines.push(
    `\nexport const routes${routesType} = ${stringifyWithCode(routes, 2)}`
  )

  return lines.join('\n') + '\n'
}

export const generateReactTemplate = (params: GenerateTemplateParams): string =>
  generateTemplate(params, REACT_TEMPLATE_CONFIG)

export const generateVueTemplate = (params: GenerateTemplateParams): string =>
  generateTemplate(params, VUE_TEMPLATE_CONFIG)
