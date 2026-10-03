import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  addConfigImport,
  makeComponentKey,
  type SharedScanContext
} from '../../../plugin/src/core/scanner'

/**
 * 契约：组件占位 key 的拼装只有一处实现。
 * 这个格式是**跨模块隐式契约** —— `template-formatter.ts` 的替换正则按它匹配（其 `\b`
 * 边界判定专门避开了「key 末尾是 `)`」这一形态）、`preview.ts` 按它反查 `cachedRoutes`。
 * 原先 `scanner.ts` 里手写三遍，改格式得靠全局搜索才敢动；这里把形态与「`(` `)` 包裹」
 * 这一关键特征钉住，避免有人在某处悄悄改成别的分隔符。
 */
describe('core/scanner - makeComponentKey', () => {
  it('拼成 `<前缀>(<相对路径>)`', () => {
    expect(makeComponentKey('element', 'src/pages/Home.tsx')).toBe(
      'element(src/pages/Home.tsx)'
    )
    expect(makeComponentKey('component', 'src/views/about.vue')).toBe(
      'component(src/views/about.vue)'
    )
  })

  it('末尾是 `)`：template-formatter 的 \\b 边界判定依赖这一点', () => {
    const key = makeComponentKey('element', 'src/pages/Home.tsx')
    expect(key.endsWith(')')).toBe(true)
    // 末尾不是标识符字符 ⇒ 该处不能加 \b，否则正则匹配不到（见 template-formatter 注释）
    expect(/\w$/.test(key)).toBe(false)
  })
})

function buildTestCtx(
  projectRoot: string,
  targetPath: string
): SharedScanContext {
  return {
    projectRoot,
    targetPath,
    isTs: true,
    configPattern: '**/*.config.ts',
    componentKeyPrefix: 'element',
    normalizeIndexPath: (filePath: string, isTs: boolean) => {
      const ext = isTs ? '.tsx' : '.jsx'
      return filePath.replace(`/index${ext}`, '') || '/'
    },
    cachedRoutes: new Map(),
    componentNames: new Set<string>(),
    cachedFunctions: new Map<string, string>(),
    cachedConfigImports: new Map()
  }
}

describe('core/scanner', () => {
  describe('addConfigImport - import 去重与路径转换', () => {
    it('应该正确添加命名导入', () => {
      const projectRoot = '/fake/project'
      const targetPath = path.join(projectRoot, 'src/router.ts')
      const configDir = path.join(projectRoot, 'src/pages/about')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        { name: 'myAction', source: './utils', kind: 'named' },
        configDir
      )

      expect(ctx.cachedConfigImports.size).toBe(1)
      const imp = Array.from(ctx.cachedConfigImports.values())[0]
      expect(imp.name).toBe('myAction')
      expect(imp.kind).toBe('named')
      expect(imp.source).toContain('utils')
    })

    it('应该正确添加默认导入', () => {
      const projectRoot = '/fake/project'
      const targetPath = path.join(projectRoot, 'src/router.ts')
      const configDir = path.join(projectRoot, 'src/pages/about')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        { name: 'HomePage', source: './components/Home', kind: 'default' },
        configDir
      )

      expect(ctx.cachedConfigImports.size).toBe(1)
      const imp = Array.from(ctx.cachedConfigImports.values())[0]
      expect(imp.kind).toBe('default')
      expect(imp.source).toContain('components/Home')
    })

    it('应该正确添加命名空间导入', () => {
      const projectRoot = '/fake/project'
      const targetPath = path.join(projectRoot, 'src/router.ts')
      const configDir = path.join(projectRoot, 'src/pages/about')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        { name: 'utils', source: './utils', kind: 'namespace' },
        configDir
      )

      expect(ctx.cachedConfigImports.size).toBe(1)
      const imp = Array.from(ctx.cachedConfigImports.values())[0]
      expect(imp.kind).toBe('namespace')
    })

    it('应该对相同 source + kind + name 进行去重（O(1) 去重）', () => {
      const projectRoot = '/fake/project'
      const targetPath = path.join(projectRoot, 'src/router.ts')
      const configDir = path.join(projectRoot, 'src/pages/about')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        { name: 'myAction', source: './utils', kind: 'named' },
        configDir
      )
      addConfigImport(
        ctx,
        { name: 'myAction', source: './utils', kind: 'named' },
        configDir
      )
      addConfigImport(
        ctx,
        { name: 'myAction', source: './utils', kind: 'named' },
        configDir
      )

      expect(ctx.cachedConfigImports.size).toBe(1)
    })

    it('应该允许同 source 下不同 kind 的导入共存', () => {
      const projectRoot = '/fake/project'
      const targetPath = path.join(projectRoot, 'src/router.ts')
      const configDir = path.join(projectRoot, 'src/pages/about')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        { name: 'defaultExport', source: './utils', kind: 'default' },
        configDir
      )
      addConfigImport(
        ctx,
        { name: 'namedExport', source: './utils', kind: 'named' },
        configDir
      )

      expect(ctx.cachedConfigImports.size).toBe(2)
    })

    it('应该对路径别名 @/ 进行正确转换', () => {
      const projectRoot = '/fake/project'
      const targetPath = path.join(projectRoot, 'src/router.ts')
      const configDir = path.join(projectRoot, 'src/pages/about')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        { name: 'myHelper', source: '@/utils/helpers', kind: 'named' },
        configDir
      )

      const imp = Array.from(ctx.cachedConfigImports.values())[0]
      expect(imp.source).not.toContain('@/')
      expect(imp.source).toContain('utils/helpers')
      expect(imp.source).not.toContain('\\')
    })

    it('应该将 Windows 反斜杠路径转换为 POSIX 风格斜杠', () => {
      const projectRoot = 'C:\\fake\\project'
      const targetPath = path.join(projectRoot, 'src\\router.ts')
      const configDir = path.join(projectRoot, 'src\\pages\\about')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        { name: 'utils', source: '.\\utils', kind: 'named' },
        configDir
      )

      const imp = Array.from(ctx.cachedConfigImports.values())[0]
      expect(imp.source).not.toContain('\\')
      expect(imp.source).toContain('/')
    })

    it('应该跳过 defineConfig（路由文件本身已定义此函数）', () => {
      const projectRoot = '/fake/project'
      const targetPath = path.join(projectRoot, 'src/router.ts')
      const configDir = path.join(projectRoot, 'src/pages/about')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        { name: 'defineConfig', source: './router', kind: 'named' },
        configDir
      )

      expect(ctx.cachedConfigImports.size).toBe(0)
    })

    it('应该正确处理带有 exported 别名的导入', () => {
      const projectRoot = '/fake/project'
      const targetPath = path.join(projectRoot, 'src/router.ts')
      const configDir = path.join(projectRoot, 'src/pages/about')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        {
          name: 'actionHandler',
          source: './utils',
          kind: 'named',
          exported: 'myAction'
        },
        configDir
      )

      expect(ctx.cachedConfigImports.size).toBe(1)
      const imp = Array.from(ctx.cachedConfigImports.values())[0]
      expect(imp.name).toBe('actionHandler')
      expect(imp.exported).toBe('myAction')
    })

    it('应该确保相对路径以 ./ 或 ../ 开头', () => {
      const projectRoot = '/fake/project'
      const targetPath = path.join(projectRoot, 'src/router.ts')
      const configDir = path.join(projectRoot, 'src/pages/about')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        { name: 'helper', source: './utils', kind: 'named' },
        configDir
      )

      const imp = Array.from(ctx.cachedConfigImports.values())[0]
      const startsWithRelativeDot =
        imp.source.startsWith('.') || imp.source.startsWith('/')
      expect(startsWithRelativeDot).toBe(true)
    })

    it('应该在不同配置目录添加相同 source 时正确解析为同一路径并去重', () => {
      const projectRoot = '/fake/project'
      const targetPath = path.join(projectRoot, 'src/router.ts')
      const configDir1 = path.join(projectRoot, 'src/pages/about')
      const configDir2 = path.join(projectRoot, 'src/pages/contact')
      const ctx = buildTestCtx(projectRoot, targetPath)

      addConfigImport(
        ctx,
        { name: 'sharedUtil', source: '../shared/utils', kind: 'named' },
        configDir1
      )
      addConfigImport(
        ctx,
        { name: 'sharedUtil', source: '../shared/utils', kind: 'named' },
        configDir2
      )

      expect(ctx.cachedConfigImports.size).toBe(1)
    })
  })
})
