import { describe, expect, it } from 'vitest'
import onoVitePluginAutoRoutes, { clearRoutesCache } from '../../../plugin/src'
import onoVitePluginAutoRoutesReact from '../../../plugin/src/react'
import onoVitePluginAutoRoutesVue from '../../../plugin/src/vue'

const PLUGIN_NAME = 'onoxm-vite-plugin-auto-router'

/** 路由虚拟模块、meta 虚拟模块与两个增强包的 runtime 入口都不能参与依赖预打包 */
const excluded = (routesId: string) => [
  routesId,
  'virtual:onoxm-auto-router/meta',
  '@onoxm/auto-router-preset-react/navigation',
  '@onoxm/auto-router-preset-vue/navigation'
]

describe('entry points', () => {
  it('index 入口默认创建 react 插件', () => {
    const plugin = onoVitePluginAutoRoutes()
    expect(plugin.name).toBe(PLUGIN_NAME)
    expect(plugin.config()).toEqual({
      optimizeDeps: { exclude: excluded('virtual:onoxm-auto-router/react') }
    })
  })

  it('index 入口支持指定 vue 框架', () => {
    const plugin = onoVitePluginAutoRoutes({ framework: 'vue' })
    expect(plugin.name).toBe(PLUGIN_NAME)
    expect(plugin.config()).toEqual({
      optimizeDeps: { exclude: excluded('virtual:onoxm-auto-router/vue') }
    })
  })

  it('react 入口创建 react 插件', () => {
    const plugin = onoVitePluginAutoRoutesReact({ pagesDir: 'src/views' })
    expect(plugin.name).toBe(PLUGIN_NAME)
    expect(plugin.config()).toEqual({
      optimizeDeps: { exclude: excluded('virtual:onoxm-auto-router/react') }
    })
  })

  it('vue 入口创建 vue 插件', () => {
    const plugin = onoVitePluginAutoRoutesVue()
    expect(plugin.name).toBe(PLUGIN_NAME)
    expect(plugin.config()).toEqual({
      optimizeDeps: { exclude: excluded('virtual:onoxm-auto-router/vue') }
    })
  })

  it('导出 clearRoutesCache', () => {
    expect(typeof clearRoutesCache).toBe('function')
  })
})
