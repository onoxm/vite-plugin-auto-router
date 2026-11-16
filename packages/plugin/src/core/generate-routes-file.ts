import fs from 'node:fs'
import path from 'node:path'
import {
  DEFAULT_CONFIG_PATTERN,
  DEFAULT_KEEP_HOME,
  DEFAULT_KEEP_ROOT,
  DEFAULT_LAZY,
  formatRoutesFile,
  useTs
} from '../utils'
import { frameworkAdapters } from './framework-adapters'
import {
  generateRoutes,
  type GenerateRoutesCommonParams,
  type GenerateRoutesOutput
} from './generator'
import { resolveRouteConfigExportName } from './inline-config'

export interface GenerateRoutesTemplateParams extends GenerateRoutesCommonParams {
  framework: 'react' | 'vue'
  pagesDir: string
  projectRoot: string
  keepHome?: boolean
  keepRoot?: boolean
  lazy?: boolean
  configPattern?: string
  /**
   * 页面内联配置开关
   * @description `undefined` / `false` 关闭；`true` 用默认导出名 `routeConfig`；
   *              字符串开启并用该名（页面与 `__layout__` 共用同一个名字）。
   *              非法名直接抛错，不做兜底。
   * @default false
   */
  routeConfig?: boolean | string
}

export const generateRoutesTemplate = async ({
  framework,
  pagesDir,
  projectRoot,
  keepHome = DEFAULT_KEEP_HOME,
  keepRoot = DEFAULT_KEEP_ROOT,
  lazy = DEFAULT_LAZY,
  configPattern = DEFAULT_CONFIG_PATTERN,
  routeConfig,
  incremental = false,
  changedFiles = [],
  log = false,
  onCodeGenerated
}: GenerateRoutesTemplateParams): Promise<GenerateRoutesOutput> => {
  const routeConfigName = resolveRouteConfigExportName(routeConfig)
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
    routeConfigName,
    resolvedPagesDir,
    projectRoot,
    incremental,
    changedFiles,
    log,
    onCodeGenerated
  })
}
