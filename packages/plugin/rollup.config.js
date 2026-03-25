// Rollup 打包配置文件
// 用于构建 @onoxm/vite-plugin-auto-router 插件

// 引入 Rollup 插件
import commonjs from '@rollup/plugin-commonjs' // 将 CommonJS 模块转换为 ES6
import json from '@rollup/plugin-json' // 支持 JSON 文件导入
import resolve from '@rollup/plugin-node-resolve' // 解析 node_modules 中的模块
import terser from '@rollup/plugin-terser' // 代码压缩和混淆
import typescript from '@rollup/plugin-typescript' // TypeScript 编译支持
import { readFileSync } from 'node:fs' // 读取 package.json
import dts from 'rollup-plugin-dts' // 生成类型声明文件（.d.ts）

// 读取 package.json 获取依赖信息
const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'))

// 外部依赖配置 - 这些模块不会被打包进最终产物
const external = [
  'vite', // Vite 作为 peerDependency
  /^node:/, // 所有 node: 开头的内置模块
  ...Object.keys(pkg.dependencies || {}), // package.json 中的 dependencies
  ...Object.keys(pkg.peerDependencies || {}) // package.json 中的 peerDependencies
]

// 基础插件配置 - 所有打包都会使用这些插件
const basePlugins = [
  resolve({
    extensions: ['.ts', '.tsx', '.js', '.jsx'] // 支持的文件扩展名
  }),
  commonjs(), // 转换 CommonJS 模块
  json(), // 支持 JSON 导入
  typescript({
    // TypeScript 编译
    tsconfig: './tsconfig.json',
    compilerOptions: {
      noEmit: false, // 允许输出文件
      importHelpers: false // 不导入 tslib 辅助函数
    }
  }),
  terser({
    // 代码压缩配置
    compress: {
      drop_console: false, // 不删除 console 语句
      drop_debugger: true // 删除 debugger 语句
    },
    format: {
      comments: false // 移除所有注释
    }
  })
]

/**
 * 创建单文件入口的打包配置
 * 用于打包 index.ts、react.ts、vue.ts 等单文件入口
 *
 * @param {string} inputFile - 源文件名（不带扩展名）
 * @param {string} outputName - 输出文件名（不带扩展名）
 * @returns {Array} Rollup 配置数组
 */
const createBundleConfig = (inputFile, outputName) => {
  return [
    // 配置1：代码打包（生成 .js 和 .cjs）
    {
      input: `src/${inputFile}.ts`, // 入口文件
      output: [
        {
          file: `dist/${outputName}.cjs`, // CommonJS 格式输出
          format: 'cjs',
          sourcemap: false, // 不生成 sourcemap
          exports: 'named' // 命名导出
        },
        {
          file: `dist/${outputName}.js`, // ES Module 格式输出
          format: 'es',
          sourcemap: false // 不生成 sourcemap
        }
      ],
      external, // 外部依赖
      plugins: basePlugins // 使用基础插件
    },
    // 配置2：类型声明打包（生成 .d.ts）
    {
      input: `src/${inputFile}.d.ts`, // 类型声明入口
      output: {
        file: `dist/${outputName}.d.ts`, // 类型声明输出
        format: 'es'
      },
      plugins: [dts()] // 使用 dts 插件生成类型
    }
  ]
}

/**
 * 创建目录入口的打包配置
 * 用于打包 generateReactRoutes/、utils/ 等目录模块
 *
 * @param {string} inputDir - 源目录名（包含 index.ts）
 * @param {string} outputName - 输出文件名（不带扩展名）
 * @returns {Array} Rollup 配置数组
 */
const createDirBundleConfig = (inputDir, outputName) => {
  return [
    // 配置1：代码打包（生成 .js 和 .cjs）
    {
      input: `src/${inputDir}/index.ts`, // 目录入口文件
      output: [
        {
          file: `dist/${outputName}.cjs`, // CommonJS 格式输出
          format: 'cjs',
          sourcemap: false,
          exports: 'named'
        },
        {
          file: `dist/${outputName}.js`, // ES Module 格式输出
          format: 'es',
          sourcemap: false
        }
      ],
      external,
      plugins: basePlugins
    },
    // 配置2：类型声明打包（生成 .d.ts）
    {
      input: `src/${inputDir}/index.ts`, // 使用 index.ts 推导类型
      output: {
        file: `dist/${outputName}.d.ts`,
        format: 'es'
      },
      plugins: [dts()]
    }
  ]
}

// 导出所有打包配置
export default [
  ...createBundleConfig('index', 'index'), // 主入口
  ...createBundleConfig('react', 'react'), // React 入口
  ...createBundleConfig('vue', 'vue'), // Vue 入口
  ...createDirBundleConfig('generateReactRoutes', 'generate-react-routes'), // React 路由生成模块
  ...createDirBundleConfig(
    'generateReactRoutesHMR',
    'generate-react-routes-hmr'
  ), // React 路由 HMR 生成模块
  ...createDirBundleConfig('generateVueRoutes', 'generate-vue-routes'), // Vue 路由生成模块
  ...createDirBundleConfig(
    'generateVueRoutesHMR',
    'generate-vue-routes-hmr'
  ), // Vue 路由 HMR 生成模块
  ...createDirBundleConfig('utils', 'utils') // 工具函数模块
]
