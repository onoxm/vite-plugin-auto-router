import path from 'node:path'
import { describe, it } from 'vitest'
import { parseConfigContent } from '../../../plugin/src/parser'

describe('调试：多配置文件 import 合并', () => {
  const projectRoot = path.resolve(__dirname, '../../../../apps/react-test')
  const srcDir = path.resolve(projectRoot, 'src')

  // 直接内联配置源码，不再依赖 demo 项目里的 *.config.* 文件
  // （这些文件在启用 migrateConfig 后会被迁移并删除）
  it('解析 lib/[id].config.ts 的 import', () => {
    const content = `import { getLib } from '../../utils'\n\nexport default { loader: () => getLib() }\n`
    const result = parseConfigContent(content)
  })

  it('解析 user/[id]/index.config.ts 的 import', () => {
    const content = `import { getUser } from '@/utils'\n\nexport default { loader: () => getUser() }\n`
    const result = parseConfigContent(content)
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
