/**
 * 框架适配器：React/Vue 的路由生成配置契约与实现
 * @description GeneratorConfig 定义跨框架适配器契约，
 *              reactAdapter/vueAdapter 是其具体实现
 */

import {
  normalizePathWithWindows,
  replaceBasename,
  stripDirPrefix
} from '../utils/path'
import { isLayoutFileName } from './route-paths'
import type { FrameworkConfig } from './routes-builder'
import type { CachedRoute } from './scanner'
import {
  generateReactComponentList,
  generateReactImportList,
  generateReactTemplate,
  generateVueImportList,
  generateVueTemplate,
  type GenerateTemplateParams
} from './templates'
import { formatReactTemplate, formatVueTemplate } from './template-formatter'

export interface GeneratorConfig extends FrameworkConfig {
  framework: 'react' | 'vue'
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  filterComponentFiles?: (pageDir: string, files: string[]) => string[]
  generateTemplate: (params: GenerateTemplateParams) => string
  formatTemplate: (
    template: string,
    cachedRoutes: Map<string, CachedRoute>,
    cachedFunctions: Map<string, string>,
    lazy: boolean
  ) => string
  generateImportList: (
    lazy: boolean,
    cachedRoutes: Map<string, CachedRoute>
  ) => string[]
  generateComponentList?: (
    lazy: boolean,
    cachedRoutes: Map<string, CachedRoute>
  ) => string[]
}

// ============================================================================
// 框架 adapter 辅助常量 & 函数（仅用于 React/Vue 配置对象内部）
// ============================================================================

const INDEX_TS_SUFFIX = 'index.ts'
const INDEX_JS_SUFFIX = 'index.js'
const INDEX_TSX_SUFFIX = 'index.tsx'
const INDEX_JSX_SUFFIX = 'index.jsx'
const INDEX_VUE_SUFFIX = 'index.vue'

const normalizeReactIndexPath = (filePath: string, isTs: boolean): string => {
  const sourceSuffix = isTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX
  const targetSuffix = isTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
  return replaceBasename(filePath, sourceSuffix, targetSuffix)
}

const normalizeVueIndexPath = (filePath: string, isTs: boolean): string => {
  return replaceBasename(
    filePath,
    INDEX_VUE_SUFFIX,
    isTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
  )
}

export const reactAdapter: GeneratorConfig = {
  framework: 'react',
  componentKey: 'element',
  componentExts: { ts: '.tsx', js: '.jsx' },
  notFoundPath: '/*',
  indexKey: 'index',
  indexValue: true,
  normalizedIndexExts: [INDEX_TS_SUFFIX, INDEX_JS_SUFFIX],
  checkComponentExists: true,
  normalizeIndexPath: normalizeReactIndexPath,
  generateTemplate: generateReactTemplate,
  formatTemplate: formatReactTemplate,
  generateImportList: generateReactImportList,
  generateComponentList: generateReactComponentList
}

export const vueAdapter: GeneratorConfig = {
  framework: 'vue',
  componentKey: 'component',
  componentExts: { ts: '.vue', js: '.vue' },
  notFoundPath: '/:pathMatch(.*)*',
  indexKey: 'path',
  indexValue: '',
  normalizedIndexExts: [INDEX_TS_SUFFIX, INDEX_JS_SUFFIX],
  // vue-router 的 RouteRecordRaw 要求 path 必填，不占段容器只能写空串；
  // React Router 用「没有 path 的 layout route」表达同一件事，故 reactAdapter 不给
  pathlessLayoutPath: '',
  normalizeIndexPath: normalizeVueIndexPath,
  filterComponentFiles: (pageDir: string, files: string[]) => {
    const normalizedDir = normalizePathWithWindows(pageDir)
    return files.filter(filePath => {
      // 按段边界剥离，而不是把目录名当子串直接替换掉：后者遇到
      // 「目录名以 pageDir 为前缀」的布局（如 `<pages>-old/...`）会把路径截错
      const relativePath = stripDirPrefix(
        normalizePathWithWindows(filePath),
        normalizedDir
      )
      // 嵌套目录里的 `__layout__.vue` 必须放行：下面两条规则只保留 `index.vue`
      // 与顶层文件，否则 `(group)/__layout__.vue`、`order/__layout__.vue` 会被静默丢弃
      if (isLayoutFileName(relativePath.split('/').pop() ?? '')) return true
      const isIndexFile = filePath.endsWith('index.vue')
      const isTopLevelFile = relativePath.split('/').length === 2
      return isIndexFile || isTopLevelFile
    })
  },
  generateTemplate: generateVueTemplate,
  formatTemplate: formatVueTemplate,
  generateImportList: generateVueImportList
}

/**
 * 框架 → adapter 映射。
 * 框架相关的差异（组件扩展名、componentKey 等）只有 adapter 这一个维护点，
 * 生成流程与 HMR 文件过滤都必须经此表取用，不得各自维护副本。
 */
export const frameworkAdapters: Record<'react' | 'vue', GeneratorConfig> = {
  react: reactAdapter,
  vue: vueAdapter
}
