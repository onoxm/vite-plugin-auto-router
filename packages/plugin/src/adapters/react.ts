import type { GeneratorConfig as FrameworkAdapter } from '../core/generator'
import {
  formatReactTemplate,
  generateReactComponentList,
  generateReactImportList,
  generateReactTemplate,
  INDEX_JS_SUFFIX,
  INDEX_TS_SUFFIX
} from '../core/generator'
import type { FileHandlerConfig } from '../core/scanner'

/**
 * React 框架适配器配置
 */
export const reactAdapter: FrameworkAdapter = {
  framework: 'react',
  componentKey: 'element',
  componentExts: ['.tsx', '.jsx'],
  indexExts: ['index.tsx', 'index.jsx'],
  normalizeIndexPath: (filePath: string, useTs: boolean) => {
    const INDEX_TSX_SUFFIX = 'index.tsx'
    const INDEX_JSX_SUFFIX = 'index.jsx'
    return filePath.includes(useTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX)
      ? filePath.replace(
          useTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX,
          useTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
        )
      : filePath
  },
  generateTemplate: generateReactTemplate,
  formatTemplate: formatReactTemplate,
  generateImportList: generateReactImportList,
  generateComponentList: generateReactComponentList
}

/**
 * React 框架扫描器配置
 */
export const reactScannerConfig: FileHandlerConfig = {
  componentExts: ['jsx', 'tsx'],
  configExts: ['js', 'ts', 'jsx', 'tsx'],
  indexFileSuffix: 'index.tsx',
  normalizeIndexPath: (filePath: string, useTs: boolean): string => {
    const INDEX_TSX_SUFFIX = 'index.tsx'
    const INDEX_JSX_SUFFIX = 'index.jsx'
    return filePath.includes(useTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX)
      ? filePath.replace(
          useTs ? INDEX_TSX_SUFFIX : INDEX_JSX_SUFFIX,
          useTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
        )
      : filePath
  },
  componentKeyPrefix: 'element'
}
