import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'vitest'
import { parseConfigContent } from '../../../plugin/src/parser'

describe('调试：多配置文件 import 合并', () => {
  const projectRoot = path.resolve(__dirname, '../../../react-test')
  const srcDir = path.resolve(projectRoot, 'src')

  it('解析 lib/[id].config.ts 的 import', () => {
    const filePath = path.resolve(srcDir, 'pages/lib/[id].config.ts')
    const content = fs.readFileSync(filePath, 'utf-8')
    const result = parseConfigContent(content, filePath)
  })

  it('解析 user/[id]/index.config.ts 的 import', () => {
    const filePath = path.resolve(srcDir, 'pages/user/[id]/index.config.ts')
    const content = fs.readFileSync(filePath, 'utf-8')
    const result = parseConfigContent(content, filePath)
  })

  it('手动模拟 scanner 中的路径解析', () => {
    const configs = [
      {
        name: 'lib',
        dir: path.resolve(srcDir, 'pages/lib'),
        sourceFromConfig: '../../utils'
      },
      {
        name: 'user',
        dir: path.resolve(srcDir, 'pages/user/[id]'),
        sourceFromConfig: '@/utils'
      }
    ]
    const targetDir = path.resolve(srcDir, 'router')

    for (const cfg of configs) {
      let source: string
      if (cfg.sourceFromConfig.startsWith('@/')) {
        const abs = path.resolve(srcDir, cfg.sourceFromConfig.slice(2))
        source = path.relative(targetDir, abs)
      } else {
        const abs = path.resolve(cfg.dir, cfg.sourceFromConfig)
        source = path.relative(targetDir, abs)
      }
      const normalized = source.replace(/\\/g, '/')
    }
  })
})
