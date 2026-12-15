/**
 * 路由文件代码模板
 * @description 集中管理生成路由文件时使用的所有模板字符串常量
 */

import { stringifyWithCode, toRelativeSpecifier } from '../utils'
import {
  DEFINE_CONFIG,
  REACT_PAGE_CONFIG_TYPE,
  VUE_PAGE_CONFIG_TYPE
} from './page-config-type'
import type { CachedRoute, ConfigImport } from './contracts'

// ============================================================
// 代码片段模板 - 类型定义 & 工具函数
// ============================================================

// 类型文本的唯一来源是 ./page-config-type.ts：同一份常量既嵌进生成文件，
// 也渲染成随包发布的 virtual.d.ts（见 scripts/dts-postprocess.ts）。
// 这里再导出一次，保持既有引用路径（packages/test 的模板用例按此导入）。
export { DEFINE_CONFIG, REACT_PAGE_CONFIG_TYPE, VUE_PAGE_CONFIG_TYPE }

// ============================================================
// 组件信息模板 - 用于生成 import 语句和组件占位符
// ============================================================

export interface ComponentInfoTemplates {
  import: string
  component: string
  lazy?: string
  lazyComponent?: string
}

/**
 * 两框架共用的 import 语句：说明符与组件名相同，构成方式完全一致
 * @description React / Vue 的差异只在 `component` / `lazy` / `lazyComponent`
 *              三个占位符写法上，静态 import 那一行不该各写一份。
 */
const buildImportStatement = (
  componentName: string,
  specifier: string
): string => `import ${componentName} from '${specifier}'`

/**
 * 按框架的占位符写法造一个「组件信息模板」生成器
 * @description React / Vue 两版的前两行（`toRelativeSpecifier` + 共用的静态 import 行）
 *              逐字相同，差异只在 `component` / `lazy` / `lazyComponent` 三个占位符。
 *              收敛在此，与 `createTemplateFormatter` 同为「差异由注入承担」的手法。
 */
const createComponentInfoTemplates =
  (
    buildParts: (
      componentName: string,
      specifier: string
    ) => Omit<ComponentInfoTemplates, 'import'>
  ) =>
  (componentName: string, relativePath: string): ComponentInfoTemplates => {
    const specifier = toRelativeSpecifier(relativePath)
    return {
      import: buildImportStatement(componentName, specifier),
      ...buildParts(componentName, specifier)
    }
  }

export const getReactComponentInfoTemplates = createComponentInfoTemplates(
  (componentName, specifier) => ({
    component: `<${componentName} />`,
    lazy: `const ${componentName} = lazy(() => import('${specifier}'))`,
    lazyComponent: `<Suspense><${componentName} /></Suspense>`
  })
)

export const getVueComponentInfoTemplates = createComponentInfoTemplates(
  (componentName, specifier) => ({
    component: `${componentName}`,
    lazyComponent: `() => import('${specifier}')`
  })
)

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
    // `exported as name` 的改名写法只在这里构造一次：default+named 与纯 named 两个分支共用
    const namedPart =
      namedItems.length > 0
        ? namedItems
            .map(i =>
              i.exported && i.exported !== i.name
                ? `${i.exported} as ${i.name}`
                : i.name
            )
            .join(', ')
        : ''
    if (defaultName && namedPart) {
      result.push(`import ${defaultName}, { ${namedPart} } from '${source}'`)
    } else if (defaultName) {
      result.push(`import ${defaultName} from '${source}'`)
    } else if (namedPart) {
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
  shouldOutputImports: (lazy: boolean) => boolean
}

const REACT_TEMPLATE_CONFIG: TemplateFrameworkConfig = {
  routeTypeName: 'RouteObject',
  routeTypeSource: 'react-router',
  pageConfigType: REACT_PAGE_CONFIG_TYPE,
  defineConfig: DEFINE_CONFIG,
  routesTypeAnnotation: ': RouteObject[]',
  shouldOutputImports: () => true
}

const VUE_TEMPLATE_CONFIG: TemplateFrameworkConfig = {
  routeTypeName: 'RouteRecordRaw',
  routeTypeSource: 'vue-router',
  pageConfigType: VUE_PAGE_CONFIG_TYPE,
  defineConfig: DEFINE_CONFIG,
  routesTypeAnnotation: ': RouteRecordRaw[]',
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

  // 组件声明块只在列表非空时输出。原先还叠了一个 `hasComponentList` 框架开关，
  // 但它对 React 恒为 true（列表长度已是充分条件）、对 Vue 恒为 false（Vue 根本没有
  // generateComponentList，列表恒空），从不改变行为 —— 属死配置，已删除。
  // 删除的安全前提（「Vue 不提供 generateComponentList」）由 routes.test.ts 的契约用例钉住：
  // 将来给 Vue 补上组件声明生成时那条用例会变红，提醒重新定义输出条件。
  if (componentList.length > 0) {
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
