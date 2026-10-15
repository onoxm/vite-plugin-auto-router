import fs from 'node:fs'
import path from 'node:path'
import {
  DEFAULT_CONFIG_PATTERN,
  DEFAULT_KEEP_HOME,
  DEFAULT_KEEP_ROOT,
  DEFAULT_LAZY,
  formatRoutesFile,
  type LogMode,
  useTs
} from '../utils'
import { frameworkAdapters } from './framework-adapters'
import { generateRoutes, type GenerateRoutesOutput } from './generator'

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
  keepHome = DEFAULT_KEEP_HOME,
  keepRoot = DEFAULT_KEEP_ROOT,
  lazy = DEFAULT_LAZY,
  configPattern = DEFAULT_CONFIG_PATTERN,
  incremental = false,
  changedFiles = [],
  log = false,
  onCodeGenerated
}: GenerateRoutesTemplateParams): Promise<GenerateRoutesOutput> => {
  const resolvedPagesDir = path.resolve(projectRoot, pagesDir)

  try {
    await fs.promises.access(resolvedPagesDir)
  } catch {
    throw new Error(
      `Pages directory not found: ${resolvedPagesDir}\n` +
        `  Please verify:\n` +
        `    1. The "pagesDir" option in your Vite config (current: "${pagesDir}")\n` +
        `    2. Create the directory if it does not exist yet`
    )
  }

  const isTs = useTs(projectRoot)

  // 虚拟模块的内部路径，同时是生成代码中相对 import 的基准路径
  const routesPath = formatRoutesFile(framework, projectRoot, isTs)

  return generateRoutes({
    routesPath,
    lazy,
    isTs,
    keepHome,
    keepRoot,
    config: frameworkAdapters[framework],
    configPattern,
    resolvedPagesDir,
    projectRoot,
    incremental,
    changedFiles,
    log,
    onCodeGenerated
  })
}
