import path from 'node:path'
import { generateRoutesTemplate } from '../../plugin/src/core/generateRoutesTemplate'

const projectRoot = path.resolve('./packages/vue-test')

generateRoutesTemplate({
  framework: 'vue',
  pagesDir: './src/views',
  projectRoot,
  lazy: false,
  configPattern: '**/*.meta.ts'
})
