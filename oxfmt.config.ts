import { defineConfig } from 'oxfmt'

export default defineConfig({
  arrowParens: 'avoid',
  bracketSameLine: false,
  bracketSpacing: true,
  embeddedLanguageFormatting: 'auto',
  htmlWhitespaceSensitivity: 'strict',
  insertPragma: false,
  jsxSingleQuote: false,
  printWidth: 80,
  proseWrap: 'preserve',
  quoteProps: 'as-needed',
  requirePragma: false,
  semi: false,
  singleAttributePerLine: false,
  singleQuote: true,
  tabWidth: 2,
  trailingComma: 'none',
  useTabs: false,
  vueIndentScriptAndStyle: true,
  endOfLine: 'lf',
  ignorePatterns: [
    'dist/**',
    'node_modules/**',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    '.gitignore',
    '.gitattributes',
    // 生成件由插件写出，格式化会在每次构建后产生新的 diff
    '**/onoxm-auto-router.d.ts'
  ]
})
