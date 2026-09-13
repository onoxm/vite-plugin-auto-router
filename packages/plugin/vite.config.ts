import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

const resolvePath = (filePath: string) =>
  fileURLToPath(new URL(filePath, import.meta.url))

/**
 * 递归收集目录下所有 .d.ts 文件
 */
function collectDtsFiles(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) collectDtsFiles(full, files)
    else if (entry.endsWith('.d.ts')) files.push(full)
  }
  return files
}

/**
 * 移除代码中的注释：跳过字符串字面量（'、"、`），保留三斜线指令（///）
 */
function stripComments(code: string): string {
  let out = ''
  let i = 0
  const n = code.length
  while (i < n) {
    const ch = code[i]
    if (ch === '"' || ch === "'" || ch === '`') {
      out += ch
      i++
      while (i < n) {
        if (code[i] === '\\' && i + 1 < n) {
          out += code[i] + code[i + 1]
          i += 2
          continue
        }
        out += code[i]
        i++
        if (code[i - 1] === ch) break
      }
      continue
    }
    if (ch === '/' && code[i + 1] === '/') {
      const lineStart = code.lastIndexOf('\n', i - 1) + 1
      const isDirective =
        code.startsWith('///', i) && code.slice(lineStart, i).trim() === ''
      const nl = code.indexOf('\n', i)
      const end = nl === -1 ? n : nl
      if (isDirective) out += code.slice(i, end)
      i = end
      continue
    }
    if (ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2)
      i = end === -1 ? n : end + 2
      continue
    }
    out += ch
    i++
  }
  return out
}

/**
 * 折叠连续空行、去除行尾空白
 */
function normalizeDts(text: string): string {
  const lines = text.split('\n').map(line => line.replace(/[ \t]+$/g, ''))
  const out: string[] = []
  for (const line of lines) {
    if (
      line.trim() === '' &&
      (out.length === 0 || out[out.length - 1].trim() === '')
    )
      continue
    out.push(line)
  }
  while (out.length > 0 && out[out.length - 1].trim() === '') out.pop()
  return out.length > 0 ? out.join('\n') + '\n' : ''
}

/**
 * 产物后处理：仅保留插件选项类型（OnoVitePluginOptionsBase 声明处）的 JSDoc，
 * 其余 .d.ts 文件中的注释全部移除
 */
function stripNonOptionDtsComments(): void {
  for (const file of collectDtsFiles(resolvePath('./dist'))) {
    const content = readFileSync(file, 'utf-8')
    if (/interface\s+OnoVitePluginOptionsBase/.test(content)) continue
    const stripped = normalizeDts(stripComments(content))
    if (stripped !== content) writeFileSync(file, stripped)
  }
}

export default defineConfig({
  build: {
    outDir: 'dist',
    lib: {
      entry: {
        index: resolvePath('./src/index.ts'), // 主入口
        react: resolvePath('./src/react.ts'), // React 入口
        vue: resolvePath('./src/vue.ts') // Vue 入口
      },
      formats: ['es']
    },
    rollupOptions: {
      external: [
        /^vite$/,
        /^node:/,
        /^react-router($|\/)/,
        /^vue-router($|\/)/
      ],
      output: {
        exports: 'named',
        comments: false,
        chunkFileNames: 'core-[hash].js'
      }
    },
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: false,
        drop_debugger: true
      },
      format: {
        comments: false
      }
    }
  },
  plugins: [
    dts({
      // 必须覆盖 src 全部源码目录：产物 .d.ts 之间会互相引用
      // （如 vite-plugin/index.d.ts → ../core/routes-cache），
      // 只列入口文件会让 dist/src/{core,parser,utils} 缺失，导致类型链断裂
      include: [
        'src/index.ts',
        'src/react.ts',
        'src/vue.ts',
        'src/virtual.d.ts',
        'src/vite-plugin/**/*.ts',
        'src/core/**/*.ts',
        'src/parser/**/*.ts',
        'src/utils/**/*.ts'
      ],
      compilerOptions: {
        // 保留 JSDoc：插件选项的注释需要进入 .d.ts 供 IDE 提示
        removeComments: false
      },
      afterBuild() {
        // vite-plugin-dts 只从 .ts 生成 .d.ts，不拷贝已有的声明文件
        const src = resolvePath('./src/virtual.d.ts')
        const dest = resolvePath('./dist/src/virtual.d.ts')
        mkdirSync(resolvePath('./dist/src'), {
          recursive: true
        })
        copyFileSync(src, dest)

        stripNonOptionDtsComments()
      }
    })
  ]
})
