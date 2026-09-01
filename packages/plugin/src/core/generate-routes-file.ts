import fs from 'node:fs'
import path from 'node:path'
import {
  DEFAULT_CONFIG_PATTERN,
  formatRoutesFile,
  type LogMode,
  useTs
} from '../utils'
import { reactAdapter, vueAdapter } from './framework-adapters'
import { generateRoutes } from './generator'

const FRAMEWORK_ADAPTERS = {
  react: reactAdapter,
  vue: vueAdapter
} as const

export interface GenerateRoutesTemplateParams {
  framework: 'react' | 'vue'
  pagesDir: string
  projectRoot: string
  keepHome?: boolean
  keepRoot?: boolean
  lazy?: boolean
  configPattern?: string
  /** 增量模式：true 表示只处理变更文件 */
  incremental?: boolean
  /** 变更文件列表：增量模式下需要处理的文件 */
  changedFiles?: string[]
  /** 输出路由树形结构（'tree'）或机器可读 JSON（'json'）到控制台 */
  log?: LogMode
  /** 生成代码的回调（虚拟模块模式） */
  onCodeGenerated?: (code: string) => void
}

export const generateRoutesTemplate = async ({
  framework,
  pagesDir,
  projectRoot,
  keepHome = false,
  keepRoot = false,
  lazy = true,
  configPattern = DEFAULT_CONFIG_PATTERN,
  incremental = false,
  changedFiles = [],
  log = false,
  onCodeGenerated
}: GenerateRoutesTemplateParams) => {
  const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

  try {
    await fs.promises.access(resolvedPagesDir)
  } catch {
    throw new Error(
      `[onoxm-auto-router] Pages directory not found: ${resolvedPagesDir}\n` +
        `  Please verify:\n` +
        `    1. The "pagesDir" option in your Vite config (current: "${pagesDir}")\n` +
        `    2. Create the directory if it does not exist yet`
    )
  }

  const isTs = useTs(projectRoot)

  // 虚拟模块的内部路径，同时是生成代码中相对 import 的基准路径
  const routesPath = formatRoutesFile(framework, projectRoot, isTs)

  await generateRoutes({
    routesPath,
    lazy,
    isTs,
    keepHome,
    keepRoot,
    config: FRAMEWORK_ADAPTERS[framework],
    configPattern,
    resolvedPagesDir,
    projectRoot,
    incremental,
    changedFiles,
    log,
    onCodeGenerated
  })
}
