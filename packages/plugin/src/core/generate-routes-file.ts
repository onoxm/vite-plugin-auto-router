import fs from 'node:fs'
import path from 'node:path'
import {
  DEFAULT_CONFIG_PATTERN,
  ROUTER_FILE_EXTENSIONS,
  deleteFile,
  formatRoutesFile,
  useTs
} from '../utils'
import { reactAdapter, vueAdapter } from './framework-adapters'
import { generateRoutes } from './generator'

const deleteRoutesFile = (routesDir: string) => {
  const dir = path.dirname(routesDir)
  const name = path.basename(routesDir)
  for (const suffix of ROUTER_FILE_EXTENSIONS) {
    deleteFile(path.join(dir, name + suffix))
  }
}

const FRAMEWORK_ADAPTERS = {
  react: reactAdapter,
  vue: vueAdapter
} as const

export interface GenerateRoutesTemplateParams {
  framework: 'react' | 'vue'
  pagesDir: string
  projectRoot: string
  routesFile?: string
  keepHome?: boolean
  keepRoot?: boolean
  lazy?: boolean
  configPattern?: string
  onGenerated?: (filePaths: string[]) => Promise<void> | void
  /** 增量模式：true 表示只处理变更文件 */
  incremental?: boolean
  /** 变更文件列表：增量模式下需要处理的文件 */
  changedFiles?: string[]
  /** 输出路由树形结构到控制台，与是否写盘无关 */
  log?: false | 'tree'
  /** 仅控制是否写盘：true 表示跳过文件写入，不影响打印 */
  dryRun?: boolean
  /** 虚拟模块模式：不写盘，通过回调返回生成的代码 */
  virtualModule?: boolean
  /** 虚拟模块模式下，生成代码的回调 */
  onCodeGenerated?: (code: string) => void
}

export const generateRoutesTemplate = async ({
  framework,
  pagesDir,
  projectRoot,
  routesFile,
  keepHome = false,
  keepRoot = false,
  lazy = true,
  configPattern = DEFAULT_CONFIG_PATTERN,
  onGenerated,
  incremental = false,
  changedFiles = [],
  log = false,
  dryRun = false,
  virtualModule = false,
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

  const formattedRoutesFile = formatRoutesFile(
    framework,
    projectRoot,
    routesFile,
    isTs
  )

  const parsedRoutesPath = path.parse(formattedRoutesFile)
  const routesDir = path.join(parsedRoutesPath.dir, parsedRoutesPath.name)

  if (!incremental && !dryRun && !virtualModule) {
    deleteRoutesFile(routesDir)
  }

  await generateRoutes({
    routesPath: formattedRoutesFile,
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
    dryRun,
    virtualModule,
    onCodeGenerated
  })

  if (!dryRun && !virtualModule) {
    await onGenerated?.([formattedRoutesFile])
  }
}
