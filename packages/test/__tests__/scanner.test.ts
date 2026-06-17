import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  addConfigImport,
  scanComponentFiles,
  scanConfigFiles,
  type SharedScanContext
} from '../../plugin/src/core/scanner'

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
  describe('public API', () => {
    it('should export scanComponentFiles as a function', () => {
      expect(typeof scanComponentFiles).toBe('function')
    })

    it('should export scanConfigFiles as a function', () => {
      expect(typeof scanConfigFiles).toBe('function')
    })

    it('scanComponentFiles should return a Record<string, string>', () => {
      const projectRoot = '/fake/project'
      const ctx = buildTestCtx(projectRoot, '/fake/project/src/routes.ts')
      const result = scanComponentFiles(
        '**/*.tsx',
        projectRoot + '/src/pages',
        undefined,
        true,
        ctx
      )
      expect(typeof result).toBe('object')
      expect(result).not.toBeNull()
    })

    it('scanConfigFiles should return a Record<string, PageConfigBase>', () => {
      const projectRoot = '/fake/project'
      const ctx = buildTestCtx(projectRoot, '/fake/project/src/routes.ts')
      const result = scanConfigFiles(
        '**/*.config.ts',
        projectRoot + '/src/pages',
        ctx
      )
      expect(typeof result).toBe('object')
      expect(result).not.toBeNull()
    })
  })

  // ==========================================================================
  // addConfigImport —— import 去重和路径规范化
  // ==========================================================================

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
      // 路径应该被转换为相对路径（不包含 @）
      expect(imp.source).not.toContain('@/')
      expect(imp.source).toContain('utils/helpers')
      // 应该是 POSIX 风格（/ 而非 \）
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
      // 不应该包含 Windows 风格反斜杠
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

      // 两个不同目录中的配置都引用 ../shared/utils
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

      // 应该被解析到同一个目标路径，实现去重
      expect(ctx.cachedConfigImports.size).toBe(1)
    })
  })
})
