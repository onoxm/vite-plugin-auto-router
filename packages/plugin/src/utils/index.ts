export { stringifyWithCode } from './code-fragment'
export {
  DEFAULT_CONFIG_PATTERN,
  DEFAULT_INJECT_TYPES,
  DEFAULT_KEEP_HOME,
  DEFAULT_KEEP_ROOT,
  DEFAULT_LAZY,
  DEFAULT_PAGES_DIR,
  HMR_DEBOUNCE_MS,
  HMR_IGNORE_PATTERNS
} from './constants'
export {
  extractConfigExtsFromPattern,
  extractIdentifier,
  globMulti,
  invalidateFileCache,
  parsePattern
} from './files'
export {
  findDuplicateProperty,
  formatRoutesFile,
  generateComponentName,
  generateUniqueComponentName,
  getDefaultExportContent,
  hasDefaultExport,
  replaceBracketsWithColon,
  useTs
} from './helpers'
// 只再导出经本 barrel 被消费的两个符号（template-formatter.ts 取用）；
// 其余 identifier-char 符号的消费者均直引 './identifier-char'，
// 从这个 barrel 再导出属死导出面，已删除（同 parser/index.ts 的 P6-3 口径）。
export { endsWithIdentifierChar, isIdentifierChar } from './identifier-char'
export {
  debug,
  info,
  log,
  logAlways,
  logError,
  type LogMode,
  logWithTime,
  setLoggerOptions,
  warn
} from './logger'
export { ensureTrailingCommaInSingleGeneric } from './minify-function'
export {
  formatPagesDir,
  getRelativePath,
  getRelativeProjectPath,
  normalizePathWithWindows,
  toRelativeSpecifier
} from './path'
export { scanWithState } from './scan-state'

export { LruMap } from './lru-map'
