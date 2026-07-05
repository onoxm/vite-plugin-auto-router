import fs from 'node:fs'
import path from 'node:path'
import {
  ensureTrailingCommaInSingleGeneric,
  extractIdentifier,
  formatFunction,
  generateComponentName,
  generateUniqueComponentName,
  getDefaultExportContent,
  getRelativePath,
  getRelativeProjectPath,
  globSyncMulti,
  hasDefaultExport,
  log,
  normalizePathWithWindows,
  parsePattern,
  scanStringAware,
  warn
} from '../utils'
import { code, isCodeFragment } from '../utils/code-fragment'
import {
  convertFunctionToArrow,
  minifyFunctionSource
} from '../utils/minify-function'

export interface PageConfigBase {
  type?: 'single' | 'wrap'
  replacePath?: string
  [key: string]: unknown
}

export interface CachedRoute {
  path: string
  componentName: string
  config?: PageConfigBase
}

export interface ConfigImport {
  name: string
  source: string
  kind: 'default' | 'named' | 'namespace'
  exported?: string
}

export interface SharedScanContext {
  projectRoot: string
  targetPath: string
  isTs: boolean
  configPattern: string
  /** 预计算的 identifier，避免重复调用 extractIdentifier */
  identifier?: string
  componentKeyPrefix: string
  normalizeIndexPath: (filePath: string, isTs: boolean) => string
  cachedRoutes: Map<string, CachedRoute>
  componentNames: Set<string>
  cachedFunctions: Map<string, string>
  // 使用 Map 实现 O(1) 去重：key = `${source}:${kind}:${name}`
  cachedConfigImports: Map<string, ConfigImport>
  // 收集所有配置文件中的顶层函数/变量定义，用于注入到生成的路由文件中
  cachedTopLevelDefs: Set<string>
  // 文件修改时间缓存：用于增量更新判断
  fileModTimes: Map<string, number>
  // 配置文件缓存：key = 配置文件相对项目路径，用于增量恢复
  cachedConfigs: Map<string, PageConfigBase>
  // 增量模式：true 表示只处理变更文件
  incremental?: boolean
  // 变更文件列表：增量模式下需要处理的文件
  changedFiles?: Set<string>
}

/**
 * 统一的 import 添加函数：处理路径别名、规范化、去重
 * 避免了在多个地方重复实现去重逻辑
 */
export function addConfigImport(
  ctx: SharedScanContext,
  imp: Omit<ConfigImport, 'source'> & { source: string },
  configDir: string
): void {
  // 跳过 defineConfig - 生成的路由文件本身已经定义了这个函数
  if (imp.name === 'defineConfig') return

  // 处理路径别名 @/ → src/
  let source = imp.source
  const targetDir = path.dirname(ctx.targetPath)
  if (source.startsWith('@/')) {
    const srcDir = path.resolve(ctx.projectRoot, 'src')
    const absPath = path.resolve(srcDir, source.slice(2))
    source = path.relative(targetDir, absPath)
  } else {
    const resolvedSource = path.resolve(configDir, source)
    source = path.relative(targetDir, resolvedSource)
  }

  // 转换为 POSIX 风格并确保以 ./ 或 ../ 开头
  const normalized = source.replace(/\\/g, '/')
  const finalSource =
    normalized.startsWith('.') || normalized.startsWith('/')
      ? normalized
      : './' + normalized

  // O(1) 去重
  const key = `${finalSource}:${imp.kind}:${imp.name}`
  if (!ctx.cachedConfigImports.has(key)) {
    ctx.cachedConfigImports.set(key, {
      name: imp.name,
      source: finalSource,
      kind: imp.kind,
      exported: imp.exported
    })
  }
}

function generateTopLevelDefName(
  relativeProjectPath: string,
  originalName: string
): string {
  const extname = path.extname(relativeProjectPath)
  const basename = path.basename(relativeProjectPath, extname)
  const dirname = path.dirname(relativeProjectPath)

  const parts = dirname.split(/[\\/]/).filter(Boolean)
  if (basename !== 'index' && basename !== 'Index') {
    parts.push(basename)
  }

  const prefix = parts
    .filter(part => part !== 'src' && part !== 'pages')
    .map(part => part.replace(/[^a-zA-Z0-9_]/g, ''))
    .join('')

  return `${prefix}${originalName}`
}

function replaceTopLevelRefsInContent(
  content: Record<string, unknown>,
  nameMap: Map<string, string>
): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(content)) {
    if (typeof value === 'function') {
      let fnStr = minifyFunctionSource(convertFunctionToArrow(value.toString()))
      fnStr = replaceTopLevelRefs(fnStr, nameMap)
      result[key] = code(fnStr)
    } else if (isCodeFragment(value)) {
      let source = minifyFunctionSource(value.source)
      source = replaceTopLevelRefs(source, nameMap)
      result[key] = code(source)
    } else {
      result[key] = value
    }
  }
  return result
}

function replaceTopLevelRefs(
  source: string,
  nameMap: Map<string, string>
): string {
  let result = source
  for (const [oldName, newName] of nameMap) {
    result = replaceVariableReferences(result, oldName, newName)
  }
  return result
}

export function replaceVariableReferences(
  source: string,
  oldName: string,
  newName: string
): string {
  let result = ''
  let braceDepth = 0
  let parenDepth = 0
  let bracketDepth = 0
  let inObjectKey = false
  let afterColon = false
  let objectDepths = new Set<number>()
  let isComputedKey = false
  let inParamList = false
  let seenArrow = false
  let inDestructuring = false

  scanStringAware(source, (ch, pos, inString) => {
    if (inString) {
      if (ch === '\\' && pos + 1 < source.length) {
        result += ch + source[pos + 1]
      } else {
        result += ch
      }
      return
    }

    if (ch === '(') {
      parenDepth++
      if (seenArrow) {
        seenArrow = false
      } else if (!inParamList) {
        let k = pos - 1
        while (k >= 0 && /\s/.test(source[k])) k--

        if (k >= 0 && source[k] === '>') {
          inParamList = true
        } else if (k >= 0 && source[k] === '{') {
          let m = k - 1
          while (m >= 0 && /\s/.test(source[m])) m--
          if (m >= 0 && source[m] === '>') {
            inParamList = true
          }
        } else if (k < 0) {
          inParamList = true
        } else {
          let wordStart = k
          while (wordStart >= 0 && /[a-zA-Z0-9_$]/.test(source[wordStart]))
            wordStart--
          const prevWord = source.slice(wordStart + 1, k + 1)

          if (prevWord === 'function' || prevWord === 'new') {
            inParamList = true
          } else if (/[a-zA-Z0-9_$]/.test(source[k])) {
            let funcStart = wordStart
            while (funcStart >= 0 && /\s/.test(source[funcStart])) funcStart--

            if (funcStart >= 0) {
              let funcWordStart = funcStart
              while (
                funcWordStart >= 0 &&
                /[a-zA-Z0-9_$]/.test(source[funcWordStart])
              )
                funcWordStart--
              const funcWord = source.slice(funcWordStart + 1, funcStart + 1)

              if (funcWord === 'function') {
                inParamList = true
              }
            }
          }
        }
      }
      result += ch
      return
    }

    if (ch === ')') {
      parenDepth--
      if (inParamList && parenDepth === 0) {
        inParamList = false
      }
      result += ch
      return
    }

    if (ch === '[') {
      bracketDepth++
      isComputedKey = objectDepths.has(braceDepth) && inObjectKey && !afterColon
      result += ch
      return
    }

    if (ch === ']') {
      bracketDepth--
      if (isComputedKey) {
        isComputedKey = false
        inObjectKey = false
        afterColon = false
      }
      result += ch
      return
    }

    if (ch === '{') {
      braceDepth++
      let k = pos - 1
      while (k >= 0 && /\s/.test(source[k])) k--
      const beforeBrace = k >= 0 ? source[k] : ''

      let isArrowFunctionBody = false
      if (beforeBrace === '>') {
        isArrowFunctionBody = true
      }

      let isArrowReturnObject = false
      if (beforeBrace === '(') {
        let m = k - 1
        while (m >= 0 && /\s/.test(source[m])) m--
        if (m >= 0 && source[m] === '>') {
          isArrowReturnObject = true
        }
      }

      let isParamDestructure = false
      if (!isArrowFunctionBody && !isArrowReturnObject && inParamList) {
        isParamDestructure = true
        inDestructuring = true
      }

      let isFunctionBody = false
      if (!isArrowFunctionBody && !isArrowReturnObject && !isParamDestructure) {
        if (beforeBrace === ')') {
          isFunctionBody = true
        }
      }

      if (!isArrowFunctionBody && !isParamDestructure && !isFunctionBody) {
        objectDepths.add(braceDepth)
        inObjectKey = true
        afterColon = false
        isComputedKey = false
      } else {
        inObjectKey = false
        afterColon = false
        isComputedKey = false
      }
      result += ch
      return
    }

    if (ch === '}') {
      objectDepths.delete(braceDepth)
      braceDepth--
      if (inDestructuring && braceDepth === 0) {
        inDestructuring = false
      }
      result += ch
      return
    }

    if (ch === ':') {
      if (
        objectDepths.has(braceDepth) &&
        inObjectKey &&
        !afterColon &&
        !isComputedKey
      ) {
        inObjectKey = false
        afterColon = true
      }
      result += ch
      return
    }

    if (ch === ',') {
      if (objectDepths.has(braceDepth)) {
        inObjectKey = true
        afterColon = false
        isComputedKey = false
      }
      result += ch
      return
    }

    if (ch === '>') {
      seenArrow = true
      result += ch
      return
    }

    if (/[a-zA-Z0-9_$]/.test(ch)) {
      let j = pos
      while (j < source.length && /[a-zA-Z0-9_$]/.test(source[j])) j++
      const word = source.slice(pos, j)

      if (word === 'get' || word === 'set') {
        result += word
        inObjectKey = true
        afterColon = false
        isComputedKey = false
        return { continue: true, pos: j - 1 }
      }

      if (word === oldName) {
        if (
          objectDepths.has(braceDepth) &&
          inObjectKey &&
          !afterColon &&
          !isComputedKey &&
          !inDestructuring
        ) {
          let k = j
          while (k < source.length && /\s/.test(source[k])) k++
          if (source[k] !== ':') {
            if (source[k] !== '(') {
              result += word + ': ' + newName
              inObjectKey = false
              afterColon = true
            } else {
              result += word
            }
          } else {
            result += word
          }
        } else if (inDestructuring) {
          result += word
        } else {
          result += newName
        }
      } else {
        result += word
      }
      return { continue: true, pos: j - 1 }
    }

    result += ch
  })

  return result
}

/**
 * 单次目录遍历，同时收集组件和配置文件。
 */
export function scanAllFiles(
  componentPattern: string,
  configPattern: string,
  pageDir: string,
  filterComponentFiles: ((files: string[]) => string[]) | undefined,
  shouldCheckDefaultExport: boolean,
  ctx: SharedScanContext
): {
  pagesComponent: Record<string, string>
  pagesConfig: Record<string, PageConfigBase>
} {
  const componentExts = parsePattern(componentPattern).extensions
  const configExts = parsePattern(configPattern).extensions

  // 单次遍历同时收集
  const { componentFiles, configFiles } = globSyncMulti(pageDir, {
    componentFiles: componentExts,
    configFiles: configExts
  })

  // 对组件文件应用用户自定义过滤或 hasDefaultExport 预检
  let filteredComponentFiles = componentFiles
  if (filterComponentFiles) {
    filteredComponentFiles = filterComponentFiles(filteredComponentFiles)
  } else if (shouldCheckDefaultExport) {
    filteredComponentFiles = filteredComponentFiles.filter(hasDefaultExport)
  }

  // 处理组件文件
  const pagesComponent: Record<string, string> = {}
  const identifier = ctx.identifier ?? extractIdentifier(configPattern)

  for (const filePath of filteredComponentFiles) {
    if (filePath.includes(identifier)) continue
    const mtime = fs.statSync(filePath).mtime.getTime()
    const cachedMtime = ctx.fileModTimes.get(filePath)

    if (ctx.incremental && cachedMtime !== undefined && cachedMtime >= mtime) {
      const relativeTargetPath = normalizePathWithWindows(
        getRelativePath(ctx.targetPath, filePath)
      )
      const key = `${ctx.componentKeyPrefix}(${relativeTargetPath})`
      if (ctx.cachedRoutes.has(key)) {
        const relativeProjectPath = getRelativeProjectPath(
          filePath,
          ctx.projectRoot
        )
        const normalizedPath = ctx.normalizeIndexPath(
          relativeProjectPath,
          ctx.isTs
        )
        pagesComponent[`/${normalizedPath}`] = key
      }
      continue
    }

    ctx.fileModTimes.set(filePath, mtime)

    const relativeProjectPath = getRelativeProjectPath(
      filePath,
      ctx.projectRoot
    )
    const normalizedPath = ctx.normalizeIndexPath(relativeProjectPath, ctx.isTs)
    const relativeTargetPath = normalizePathWithWindows(
      getRelativePath(ctx.targetPath, filePath)
    )

    const baseComponentName = generateComponentName(relativeTargetPath)
    const componentName = generateUniqueComponentName(
      baseComponentName,
      ctx.componentNames
    )
    const key = `${ctx.componentKeyPrefix}(${relativeTargetPath})`

    pagesComponent[`/${normalizedPath}`] = key
    ctx.cachedRoutes.set(key, {
      path: relativeTargetPath,
      componentName
    })
  }

  if (ctx.incremental && ctx.changedFiles) {
    for (const filePath of ctx.changedFiles) {
      if (
        !filteredComponentFiles.includes(filePath) &&
        !configFiles.includes(filePath)
      ) {
        ctx.fileModTimes.delete(filePath)
      }
    }
  }

  // 处理配置文件
  const pagesConfig: Record<string, PageConfigBase> = {}

  for (const filePath of configFiles) {
    const mtime = fs.statSync(filePath).mtime.getTime()
    const cachedMtime = ctx.fileModTimes.get(filePath)

    if (ctx.incremental && cachedMtime !== undefined && cachedMtime >= mtime) {
      const relativeProjectPath = getRelativeProjectPath(
        filePath,
        ctx.projectRoot
      )
      const configKey = `/${relativeProjectPath}`

      const cachedConfig = ctx.cachedConfigs.get(relativeProjectPath)

      if (cachedConfig) {
        pagesConfig[configKey] = cachedConfig
      }
      continue
    }

    ctx.fileModTimes.set(filePath, mtime)

    const relativeProjectPath = getRelativeProjectPath(
      filePath,
      ctx.projectRoot
    )
    const parsed = getDefaultExportContent(filePath)
    if (parsed) {
      const { value: content, imports, topLevelDefs, hasNamedExport } = parsed

      if (hasNamedExport) {
        warn(
          `${filePath} contains named exports, which is not allowed in config files. Skipping this config file.`
        )
        continue
      }

      const nameMap = new Map<string, string>()
      const regexCache = new Map<string, RegExp>()
      if (topLevelDefs.length > 0) {
        for (let i = 0; i < topLevelDefs.length; i++) {
          const def = topLevelDefs[i]
          const newName = generateTopLevelDefName(relativeProjectPath, def.name)
          nameMap.set(def.name, newName)

          let renamedSource = def.source
          if (def.name) {
            let regex = regexCache.get(def.name)
            if (!regex) {
              regex = new RegExp(`\\b${def.name}\\b`, 'g')
              regexCache.set(def.name, regex)
            }
            renamedSource = renamedSource.replace(regex, newName)
          }

          const defKey = `${relativeProjectPath}-topLevel-${i}`
          ctx.cachedTopLevelDefs.add(defKey)
          ctx.cachedFunctions.set(
            defKey,
            ensureTrailingCommaInSingleGeneric(renamedSource)
          )
        }
      }

      if (imports.length > 0) {
        const configDir = path.dirname(filePath)
        for (const imp of imports) {
          addConfigImport(ctx, imp, configDir)
        }
      }

      const processedContent =
        nameMap.size > 0
          ? replaceTopLevelRefsInContent(content, nameMap)
          : content

      const configKey = `/${relativeProjectPath}`
      const configData = formatFunction(
        relativeProjectPath,
        processedContent,
        ctx.cachedFunctions
      )

      pagesConfig[configKey] = configData
      ctx.cachedConfigs.set(relativeProjectPath, configData)

      for (const [, route] of ctx.cachedRoutes) {
        if (route.path) {
          const routeConfigPath = route.path.replace(
            /\.(tsx|jsx)$/,
            `.config.${ctx.isTs ? 'ts' : 'js'}`
          )
          if (relativeProjectPath.endsWith(routeConfigPath)) {
            route.config = configData
            break
          }
        }
      }
    } else {
      log(
        `${filePath} does not conform to configuration file requirements, skipping.`
      )
    }
  }

  return { pagesComponent, pagesConfig }
}
