import type { GeneratorConfig as FrameworkAdapter } from '../core/generator'
import {
  formatReactTemplate,
  generateReactComponentList,
  generateReactImportList,
  generateReactTemplate
} from '../core/generator'
import { normalizeReactIndexPath } from '../utils'

/**
 * React 框架适配器配置
 */
export const reactAdapter: FrameworkAdapter = {
  framework: 'react',
  componentKey: 'element',
  componentExts: ['.tsx', '.jsx'],
  notFoundPath: '/*',
  indexKey: 'index',
  indexValue: true,
  indexExts: ['index.tsx', 'index.jsx'],
  normalizedIndexExts: ['index.ts', 'index.js'],
  autoRouterExts: { ts: '.tsx', js: '.jsx' },
  checkComponentExists: true,
  normalizeIndexPath: normalizeReactIndexPath,
  generateTemplate: generateReactTemplate,
  formatTemplate: formatReactTemplate,
  generateImportList: generateReactImportList,
  generateComponentList: generateReactComponentList
}
