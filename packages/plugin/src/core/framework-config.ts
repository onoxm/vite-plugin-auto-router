import { normalizeReactIndexPath, normalizeVueIndexPath } from '../utils'
import type { GeneratorConfig } from './generator'
import {
  formatReactTemplate,
  formatVueTemplate,
  generateReactComponentList,
  generateReactImportList,
  generateReactTemplate,
  generateVueImportList,
  generateVueTemplate
} from './generator'

export const reactAdapter: GeneratorConfig = {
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

export const vueAdapter: GeneratorConfig = {
  framework: 'vue',
  componentKey: 'component',
  componentExts: ['.vue'],
  notFoundPath: '/:pathMatch(.*)*',
  indexKey: 'path',
  indexValue: '',
  indexExts: ['index.vue'],
  normalizedIndexExts: ['index.ts', 'index.js'],
  autoRouterExts: { ts: '.ts', js: '.js' },
  normalizeIndexPath: normalizeVueIndexPath,
  filterComponentFiles: (pageDir: string, files: string[]) =>
    files
      .map(f => {
        if (f.includes('index.vue')) return f
        else {
          const pathArr = f
            .replace(pageDir.replaceAll('\\', '/'), '')
            .split('/')
          if (pathArr.length === 2) return f
        }
      })
      .filter(Boolean) as string[],
  generateTemplate: generateVueTemplate,
  formatTemplate: formatVueTemplate,
  generateImportList: generateVueImportList
}
