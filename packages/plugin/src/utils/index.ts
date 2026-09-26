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
  clearFileCache,
  extractConfigExtsFromPattern,
  extractIdentifier,
  globMulti,
  invalidateFileCache,
  parsePattern
} from './files'
export {
  findDuplicateProperty,
  formatFunction,
  formatRoutesFile,
  generateComponentName,
  generateUniqueComponentName,
  getDefaultExportContent,
  hasDefaultExport,
  replaceBracketsWithColon,
  useTs
} from './helpers'
export {
  endsWithIdentifierChar,
  isIdentifierChar,
  isIdentifierCharCode,
  isIdentifierStartCharCode,
  isJsxAttrNameCharCode,
  isValidIdentifier
} from './identifier-char'
export {
  debug,
  log,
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
