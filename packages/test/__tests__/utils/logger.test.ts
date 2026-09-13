import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  debug,
  log,
  logError,
  logWithTime,
  setLoggerOptions,
  warn
} from '../../../plugin/src/utils/logger'

const PREFIX = '[onoxm-auto-router]'

describe('utils/logger', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setLoggerOptions({ mode: false })
  })

  describe('插件名前缀唯一性', () => {
    it('warn 拼接一次前缀', () => {
      setLoggerOptions({ mode: 'tree' })
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      warn('something failed')

      expect(spy).toHaveBeenCalledWith(`${PREFIX} WARN: something failed`)
    })

    it('消息里手写的前缀会被剥离，不产生双重前缀', () => {
      setLoggerOptions({ mode: 'tree' })
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      warn(`${PREFIX} Failed to inject virtual module types`)

      expect(spy).toHaveBeenCalledWith(
        `${PREFIX} WARN: Failed to inject virtual module types`
      )
      expect(spy.mock.calls[0][0]).not.toContain(`${PREFIX} WARN: ${PREFIX}`)
    })

    it('logError 同样不会双重前缀', () => {
      setLoggerOptions({ mode: 'tree' })
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

      logError(`${PREFIX} Pages directory not found`)

      expect(spy).toHaveBeenCalledWith(
        `${PREFIX} ERROR: Pages directory not found`
      )
    })

    it('log 不会重复拼接已有前缀', () => {
      setLoggerOptions({ mode: 'tree' })
      const spy = vi.spyOn(console, 'log').mockImplementation(() => {})

      log(`${PREFIX} ready`)

      expect(spy).toHaveBeenCalledWith(`${PREFIX} ready`)
    })

    it('debug 使用 DEBUG 级别且前缀唯一', () => {
      setLoggerOptions({ mode: 'tree' })
      const spy = vi.spyOn(console, 'debug').mockImplementation(() => {})

      debug('scanning')

      expect(spy).toHaveBeenCalledWith(`${PREFIX} DEBUG: scanning`)
    })

    it('logWithTime 追加耗时且前缀唯一', () => {
      setLoggerOptions({ mode: 'tree' })
      const spy = vi.spyOn(console, 'log').mockImplementation(() => {})

      logWithTime('generated', Date.now())

      const arg = spy.mock.calls[0][0] as string
      expect(arg.startsWith(`${PREFIX} generated (`)).toBe(true)
      expect(arg.endsWith('ms)')).toBe(true)
    })

    it('插件名作为消息内容出现时不误剥离', () => {
      setLoggerOptions({ mode: 'tree' })
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      warn("cannot resolve 'virtual:onoxm-auto-router/react'")

      expect(spy).toHaveBeenCalledWith(
        `${PREFIX} WARN: cannot resolve 'virtual:onoxm-auto-router/react'`
      )
    })
  })

  describe('输出模式契约', () => {
    it('非 tree 模式下 log / debug / logWithTime 静默', () => {
      setLoggerOptions({ mode: 'json' })
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {})

      log('x')
      debug('x')
      logWithTime('x', Date.now())

      expect(logSpy).not.toHaveBeenCalled()
      expect(debugSpy).not.toHaveBeenCalled()
    })

    it('false 模式下 warn 仍然输出到 stderr', () => {
      setLoggerOptions({ mode: false })
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      warn('always visible')

      expect(spy).toHaveBeenCalledWith(`${PREFIX} WARN: always visible`)
    })

    it('warn 携带 error 时追加 Error 信息', () => {
      setLoggerOptions({ mode: false })
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      warn('failed', new Error('boom'))

      const arg = spy.mock.calls[0][0] as string
      expect(arg).toContain(`${PREFIX} WARN: failed`)
      expect(arg).toContain('Error: boom')
    })
  })
})
