export const DEFAULT_PAGES_DIR = './src/pages'
export const DEFAULT_CONFIG_PATTERN = '/**/*.config.{js,ts,jsx,tsx}'
export const DEFAULT_LAZY = true
export const DEFAULT_KEEP_HOME = false
export const DEFAULT_KEEP_ROOT = false
/** 是否在 TS 项目里自动注入虚拟模块类型引用（写入 `vite-env.d.ts`） */
export const DEFAULT_INJECT_TYPES = true

/** HMR 重建防抖间隔（内部固定值，不再作为用户选项暴露） */
export const HMR_DEBOUNCE_MS = 100

export const HMR_IGNORE_PATTERNS: ReadonlyArray<RegExp> = [
  /node_modules/,
  /\.git/,
  /\.DS_Store$/,
  /~$/,
  /\.swp$/,
  /\.tmp$/,
  /Thumbs\.db$/
]

export const SOURCE_FILE_EXTENSIONS = [
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.vue'
] as const
