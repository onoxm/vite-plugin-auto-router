const fs = require('fs')
const path = require('path')

const testDir = path.join(__dirname, '..', '__tests__')

const fileMapping = {
  'debug-async-parse.test.ts': 'parser',
  'debug-config-flow.test.ts': 'parser',
  'debug-import-dep.test.ts': 'parser',
  'debug-import-function.test.ts': 'parser',
  'debug-minify.test.ts': 'parser',
  'debug-lib-config.test.ts': 'parser',
  'debug-nested.test.ts': 'parser',
  'debug-fix109.test.ts': 'utils',
  'debug-real-function.test.ts': 'utils',
  'debug-minify-semicolon.test.ts': 'utils',
  'debug-gen-react-routes.test.ts': 'core',
  'hmr-optimization.test.ts': 'vite-plugin',
  'scanner.test.ts': 'core',
  'routes.test.ts': 'core',
  'generator.test.ts': 'core',
  'templates.test.ts': 'core',
  'ast-parser.test.ts': 'parser',
  'helpers.test.ts': 'utils',
  'path.test.ts': 'utils',
  'extractIdentifier.test.ts': 'utils',
  'debug-multi-config-imports.test.ts': 'core',
  'debug-parse-step.test.ts': 'parser',
  'debug-full-flow.test.ts': 'core',
  'debug-semicolon.test.ts': 'utils',
  'debug-trailing-comma.test.ts': 'utils'
}

let moved = 0
let skipped = 0

for (const [file, dir] of Object.entries(fileMapping)) {
  const src = path.join(testDir, file)
  if (!fs.existsSync(src)) {
    console.log(`Skipping (not found): ${file}`)
    skipped++
    continue
  }

  const destDir = path.join(testDir, dir)
  const dest = path.join(destDir, file)

  if (fs.existsSync(dest)) {
    console.log(`Skipping (already exists): ${dir}/${file}`)
    skipped++
    continue
  }

  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true })
  }

  let content = fs.readFileSync(src, 'utf-8')
  content = content.replace(
    /from '\.\.\/\.\.\/plugin/g,
    "from '../../../plugin"
  )
  fs.writeFileSync(dest, content, 'utf-8')
  fs.unlinkSync(src)
  moved++
  console.log(`Moved: ${file} -> ${dir}/${file}`)
}

console.log(`\nDone. Moved: ${moved}, Skipped: ${skipped}`)
