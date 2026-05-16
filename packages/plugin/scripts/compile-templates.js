#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const TEMPLATES_DIR = path.resolve('src/templates')
const OUTPUT_DIR = path.resolve('src/templates-compiled')

function walkDir(dir, fileList = []) {
  const files = fs.readdirSync(dir)
  for (const file of files) {
    const filePath = path.join(dir, file)
    if (fs.statSync(filePath).isDirectory()) {
      walkDir(filePath, fileList)
    } else if (file.endsWith('.ejs')) {
      const relativePath = path.relative(TEMPLATES_DIR, filePath)
      fileList.push(relativePath)
    }
  }
  return fileList
}

function compileTemplates() {
  // 创建输出目录
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  }

  // 查找所有 EJS 模板
  const ejsFiles = walkDir(TEMPLATES_DIR)

  const exports = []

  for (const file of ejsFiles) {
    const templatePath = path.join(TEMPLATES_DIR, file)
    const templateContent = fs.readFileSync(templatePath, 'utf-8')

    // 转义特殊字符
    const escaped = templateContent
      .replace(/\\/g, '\\\\')
      .replace(/`/g, '\\`')
      .replace(/\$/g, '\\$')

    // 生成 TypeScript 文件名
    const tsFile = file.replace(/\.ejs$/, '.ts')
    const outputPath = path.join(OUTPUT_DIR, tsFile)

    // 确保输出目录存在
    const outputDir = path.dirname(outputPath)
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true })
    }

    // 生成 TypeScript 文件
    const tsContent = `// Auto-generated file - DO NOT EDIT!
export const template = \`${escaped}\`
`

    fs.writeFileSync(outputPath, tsContent)
    console.log(`✓ Compiled ${file} → ${tsFile}`)

    // 收集导出信息 - 先去掉 .ejs 后缀
    const importPath = `./${tsFile.replace(/\\/g, '/').replace(/\.ts$/, '')}`
    const exportName = file
      .replace(/\.ejs$/, '')
      .replace(/\\/g, '_')
      .replace(/[^a-zA-Z0-9_]/g, '')
    exports.push(`export { template as ${exportName} } from '${importPath}'`)
  }

  // 生成索引文件
  const indexContent = `// Auto-generated file - DO NOT EDIT!
${exports.join('\n')}
`

  fs.writeFileSync(path.join(OUTPUT_DIR, 'index.ts'), indexContent)
  console.log('✓ Generated templates-compiled/index.ts')
}

compileTemplates()
