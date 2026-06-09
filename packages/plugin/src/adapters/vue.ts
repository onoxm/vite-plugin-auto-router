import type { GeneratorConfig as FrameworkAdapter } from '../core/generator'
import {
  formatVueTemplate,
  generateVueImportList,
  generateVueTemplate
} from '../core/generator'
import { normalizeVueIndexPath } from '../utils'

/**
 * Vue 框架适配器配置
 */
export const vueAdapter: FrameworkAdapter = {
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
