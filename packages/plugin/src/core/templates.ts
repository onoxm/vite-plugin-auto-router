/**
 * 路由文件代码模板
 * @description 集中管理生成路由文件时使用的所有模板字符串常量
 */

import type { CachedRoute } from './scanner'

// ============================================================
// 代码片段模板 - 类型定义 & 工具函数
// ============================================================

export const REACT_PAGE_CONFIG_TYPE = `type PageConfig = Partial<
  Omit<RouteObject, 'Component' | 'element' | 'children'> & {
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
): ComponentInfoTemplates => ({
  import: `import ${componentName} from './${relativePath}'`,
  component: `<start><${componentName} /></end>`,
  lazy: `const ${componentName} = lazy(() => import('${relativePath}'))`,
  lazyComponent: `<start><Suspense><${componentName} /></Suspense></end>`
})

export const getVueComponentInfoTemplates = (
  componentName: string,
  relativePath: string
): ComponentInfoTemplates => ({
  import: `import ${componentName} from './${relativePath}'`,
  component: `<start>${componentName}</end>`,
  lazyComponent: `<start>() => import('${relativePath}')</end>`
})

// ============================================================
// import 语句生成
// ============================================================

export const generateReactImportList = (
  lazy: boolean,
  cachedRoutes: Map<string, CachedRoute>
): string[] => {
  if (lazy) return ["import { lazy, Suspense } from 'react'"]

  return Array.from(
    cachedRoutes.values(),
    route =>
      getReactComponentInfoTemplates(route.componentName, route.path).import
  )
}

export const generateReactComponentList = (
  lazy: boolean,
  cachedRoutes: Map<string, CachedRoute>
): string[] => {
  if (!lazy) return []

  return Array.from(
    cachedRoutes.values(),
    route =>
      getReactComponentInfoTemplates(route.componentName, route.path).lazy!
  )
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
  configImports?: Array<{
    name: string
    source: string
    kind: 'default' | 'named' | 'namespace'
    exported?: string
  }>
}

function resolveParams(args: IArguments | unknown[]): GenerateTemplateParams {
  const first = args[0]
  if (first && typeof first === 'object' && !Array.isArray(first)) {
    const p = first as Partial<GenerateTemplateParams>
    return {
      routes: (p.routes as unknown[]) || [],
      importList: p.importList || [],
      componentList: p.componentList || [],
      isTs: p.isTs !== false,
      lazy: p.lazy || false,
      configImports: p.configImports || undefined
    }
  }
  return {
    routes: (args[0] as unknown[]) || [],
    importList: (args[1] as string[]) || [],
    componentList: (args[2] as string[]) || [],
    isTs: args[3] !== false,
    lazy: (args[4] as boolean) || false,
    configImports: undefined
  }
}

function renderConfigImports(
  configImports: NonNullable<GenerateTemplateParams['configImports']>
): string[] {
  // 按 source 分组，避免同一个 source 生成多个 import 语句
  const bySource: Record<
    string,
    Array<{
      name: string
      kind: 'default' | 'named' | 'namespace'
      exported?: string
    }>
  > = {}
  // 去重：同名同 source 的导入只保留一次
  const seen = new Set<string>()
  for (const imp of configImports) {
    const key = `${imp.source}:${imp.kind}:${imp.name}`
    if (seen.has(key)) continue
    seen.add(key)
    if (!bySource[imp.source]) bySource[imp.source] = []
    bySource[imp.source].push({
      name: imp.name,
      kind: imp.kind,
      exported: imp.exported
    })
  }
  const result: string[] = []
  for (const source of Object.keys(bySource)) {
    const items = bySource[source]
    // 分 default, named, namespace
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

export const generateReactTemplate = function (
  this: unknown,
  ...args: unknown[]
): string {
  const { routes, importList, componentList, isTs, configImports } =
    resolveParams(args)
  const lines: string[] = []

  lines.push('// Auto-generated by ono-auto-router')

  if (isTs) {
    lines.push(`import type { RouteObject } from 'react-router'`)
  }

  for (const imp of importList) {
    lines.push(imp)
  }

  if (configImports && configImports.length > 0) {
    for (const imp of renderConfigImports(configImports)) {
      lines.push(imp)
    }
  }

  if (isTs) {
    lines.push('')
    lines.push(REACT_PAGE_CONFIG_TYPE)
    lines.push('')
    lines.push(REACT_DEFINE_CONFIG)
  }

  if (componentList.length > 0) {
    lines.push('')
    for (const comp of componentList) {
      lines.push(comp)
    }
  }

  const routesType = isTs ? ': RouteObject[]' : ''
  lines.push(
    `\nexport const routes${routesType} = ${JSON.stringify(routes, null, 2)}`
  )

  return lines.join('\n') + '\n'
}

export const generateVueTemplate = function (
  this: unknown,
  ...args: unknown[]
): string {
  const { routes, importList, isTs, lazy, configImports } = resolveParams(args)
  const lines: string[] = []

  lines.push('// Auto-generated by ono-auto-router')

  if (isTs) {
    lines.push(`import type { RouteRecordRaw } from 'vue-router'`)
  }

  if (!lazy) {
    for (const imp of importList) {
      lines.push(imp)
    }
  }

  if (configImports && configImports.length > 0) {
    for (const imp of renderConfigImports(configImports)) {
      lines.push(imp)
    }
  }

  if (isTs) {
    lines.push('')
    lines.push(VUE_PAGE_CONFIG_TYPE)
    lines.push('')
    lines.push(VUE_DEFINE_CONFIG)
  }

  const routesType = isTs ? ': RouteRecordRaw[]' : ''
  lines.push(
    `\nexport const routes${routesType} = ${JSON.stringify(routes, null, 2)}`
  )

  return lines.join('\n') + '\n'
}
