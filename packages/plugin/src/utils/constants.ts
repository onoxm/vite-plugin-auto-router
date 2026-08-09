export const DEFAULT_PAGES_DIR = './src/pages'
export const DEFAULT_CONFIG_PATTERN = '/**/*.config.{js,ts,jsx,tsx}'
export const DEFAULT_LAZY = true
export const DEFAULT_HMR = true
export const DEFAULT_KEEP_HOME = false
export const DEFAULT_KEEP_ROOT = false

export const HMR_DEBOUNCE_MS = 200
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
export const ROUTER_FILE_EXTENSIONS = ['.js', '.ts', '.jsx', '.tsx'] as const
