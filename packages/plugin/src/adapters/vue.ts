import type { GeneratorConfig as FrameworkAdapter } from '../core/generator'
import {
  formatVueTemplate,
  generateVueImportList,
  generateVueTemplate,
  INDEX_JS_SUFFIX,
  INDEX_TS_SUFFIX
} from '../core/generator'
import type { FileHandlerConfig } from '../core/scanner'

/**
 * Vue 框架适配器配置
 */
export const vueAdapter: FrameworkAdapter = {
  framework: 'vue',
  componentKey: 'component',
  componentExts: ['.vue'],
  indexExts: ['index.vue'],
  normalizeIndexPath: (filePath: string, useTs: boolean) => {
    const INDEX_VUE_SUFFIX = 'index.vue'
    return filePath.replace(
      INDEX_VUE_SUFFIX,
      useTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
    )
  },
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

/**
 * Vue 框架扫描器配置
 */
export const vueScannerConfig: FileHandlerConfig = {
  componentExts: ['vue'],
  configExts: ['js', 'ts'],
  indexFileSuffix: 'index.vue',
  normalizeIndexPath: (filePath: string, useTs: boolean): string => {
    const INDEX_VUE_SUFFIX = 'index.vue'
    return filePath.replace(
      INDEX_VUE_SUFFIX,
      useTs ? INDEX_TS_SUFFIX : INDEX_JS_SUFFIX
    )
  },
  componentKeyPrefix: 'component'
}
