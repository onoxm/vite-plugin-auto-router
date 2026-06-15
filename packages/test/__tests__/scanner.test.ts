import { describe, expect, it } from 'vitest'
import {
  scanComponentFiles,
  scanConfigFiles
} from '../../plugin/src/core/scanner'

function buildTestCtx(projectRoot: string, targetPath: string) {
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
    cachedFunctions: new Map<string, string>()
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
})
