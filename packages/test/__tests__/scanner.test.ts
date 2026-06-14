import { describe, expect, it } from 'vitest'
import {
  createScanner,
  type FileHandlerConfig
} from '../../plugin/src/core/scanner'

const mockReactHandlerConfig: FileHandlerConfig = {
  componentExts: ['.tsx', '.jsx'],
  configExts: ['.config.ts', '.config.js'],
  indexFileSuffix: 'index',
  normalizeIndexPath: (filePath: string, isTs: boolean) => {
    const ext = isTs ? '.tsx' : '.jsx'
    return filePath.replace(`/index${ext}`, '') || '/'
  },
  componentKeyPrefix: 'element'
}

const mockVueHandlerConfig: FileHandlerConfig = {
  componentExts: ['.vue'],
  configExts: ['.config.ts', '.config.js'],
  indexFileSuffix: 'index',
  normalizeIndexPath: (filePath: string, _isTs: boolean) => {
    return filePath.replace('/index.vue', '') || '/'
  },
  componentKeyPrefix: 'component'
}

describe('core/scanner', () => {
  describe('createScanner function', () => {
    it('should export createScanner function', () => {
      expect(typeof createScanner).toBe('function')
    })

    it('should create a scanner function', () => {
      const scanner = createScanner(mockReactHandlerConfig)
      expect(typeof scanner).toBe('function')
    })
  })

  describe('mockHandlerConfig', () => {
    it('should have mockReactHandlerConfig defined', () => {
      expect(mockReactHandlerConfig).toBeDefined()
    })

    it('should have mockVueHandlerConfig defined', () => {
      expect(mockVueHandlerConfig).toBeDefined()
    })
  })
})
