import { describe, expect, it } from 'vitest'
import {
  formatReactTemplate,
  formatVueTemplate
} from '../../../plugin/src/core/template-formatter'
import type {
  CachedRoute,
  ConfigImport
} from '../../../plugin/src/core/scanner'
import {
  DEFINE_CONFIG,
  REACT_PAGE_CONFIG_TYPE,
  VUE_PAGE_CONFIG_TYPE,
  generateReactComponentList,
  generateReactImportList,
  generateReactTemplate,
  generateVueImportList,
  generateVueTemplate,
  getReactComponentInfoTemplates,
  getVueComponentInfoTemplates,
  renderConfigImports,
  type ComponentInfoTemplates
} from '../../../plugin/src/core/templates'

const createMockRoute = (componentName: string, path: string): CachedRoute => ({
  path,
  componentName
})

const createCachedRoutes = (
  routes: Array<{ key: string; componentName: string; path: string }>
): Map<string, CachedRoute> => {
  const map = new Map<string, CachedRoute>()
  for (const r of routes) {
    map.set(r.key, createMockRoute(r.componentName, r.path))
  }
  return map
}

describe('core/templates - 常量定义', () => {
  it('REACT_PAGE_CONFIG_TYPE 应该包含 RouteObject 引用', () => {
    expect(REACT_PAGE_CONFIG_TYPE).toContain('RouteObject')
    expect(REACT_PAGE_CONFIG_TYPE).toContain('PageConfig')
    expect(REACT_PAGE_CONFIG_TYPE).toContain('Omit')
    expect(REACT_PAGE_CONFIG_TYPE).toContain('Component')
    expect(REACT_PAGE_CONFIG_TYPE).toContain('element')
    expect(REACT_PAGE_CONFIG_TYPE).toContain('children')
  })

  it('DEFINE_CONFIG 应该导出 defineConfig 函数（React / Vue 共用同一常量）', () => {
    expect(DEFINE_CONFIG).toContain('export const defineConfig')
    expect(DEFINE_CONFIG).toContain('PageConfig')
  })

  it('VUE_PAGE_CONFIG_TYPE 应该包含 RouteRecordRaw 引用', () => {
    expect(VUE_PAGE_CONFIG_TYPE).toContain('RouteRecordRaw')
    expect(VUE_PAGE_CONFIG_TYPE).toContain('PageConfig')
    expect(VUE_PAGE_CONFIG_TYPE).toContain('Omit')
    expect(VUE_PAGE_CONFIG_TYPE).toContain('component')
    expect(VUE_PAGE_CONFIG_TYPE).toContain('children')
  })

  it('PageConfig 的 type 字段带 @deprecated 标注（wrap 由 __layout__ 取代）', () => {
    for (const type of [REACT_PAGE_CONFIG_TYPE, VUE_PAGE_CONFIG_TYPE]) {
      expect(type).toContain('@deprecated')
      expect(type).toContain('__layout__')
    }
  })
})

describe('core/templates - getReactComponentInfoTemplates', () => {
  let info: ComponentInfoTemplates

  it('应该返回 import 语句', () => {
    info = getReactComponentInfoTemplates('HomePage', 'pages/HomePage')
    expect(info.import).toBe("import HomePage from './pages/HomePage'")
  })

  it('应该返回 JSX 组件占位符', () => {
    info = getReactComponentInfoTemplates('HomePage', 'pages/HomePage')
    expect(info.component).toBe('<HomePage />')
  })

  it('应该返回 lazy 模式的组件定义语句', () => {
    info = getReactComponentInfoTemplates('HomePage', 'pages/HomePage')
    expect(info.lazy).toBe(
      "const HomePage = lazy(() => import('./pages/HomePage'))"
    )
  })

  it('应该返回 lazy 模式的 Suspense 组件占位符', () => {
    info = getReactComponentInfoTemplates('HomePage', 'pages/HomePage')
    expect(info.lazyComponent).toBe('<Suspense><HomePage /></Suspense>')
  })

  it('不同组件名称应生成不同的模板内容', () => {
    const infoA = getReactComponentInfoTemplates('Home', 'pages/Home')
    const infoB = getReactComponentInfoTemplates('About', 'pages/About')

    expect(infoA.import).not.toBe(infoB.import)
    expect(infoA.component).not.toBe(infoB.component)
    expect(infoA.lazy).not.toBe(infoB.lazy)
    expect(infoA.lazyComponent).not.toBe(infoB.lazyComponent)
  })
})

describe('core/templates - getVueComponentInfoTemplates', () => {
  it('应该返回 import 语句', () => {
    const info = getVueComponentInfoTemplates('HomePage', 'views/HomePage')
    expect(info.import).toBe("import HomePage from './views/HomePage'")
  })

  it('应该返回组件占位符（无 JSX）', () => {
    const info = getVueComponentInfoTemplates('HomePage', 'views/HomePage')
    expect(info.component).toBe('HomePage')
  })

  it('应该返回 lazy 模式的组件占位符（动态 import）', () => {
    const info = getVueComponentInfoTemplates('HomePage', 'views/HomePage')
    expect(info.lazyComponent).toBe("() => import('./views/HomePage')")
  })

  it('Vue 模板不应该包含 lazy 属性（因为 Vue 不需要 lazy 变量）', () => {
    const info = getVueComponentInfoTemplates('HomePage', 'views/HomePage')
    expect(info.lazy).toBeUndefined()
  })
})

describe('core/templates - generateReactImportList', () => {
  it('lazy=true 且无路由时应返回空数组（没有路由需要 lazy/Suspense）', () => {
    const cachedRoutes = createCachedRoutes([])
    const result = generateReactImportList(true, cachedRoutes)
    expect(result).toEqual([])
  })

  it('lazy=false 且无路由时应返回空数组', () => {
    const cachedRoutes = createCachedRoutes([])
    const result = generateReactImportList(false, cachedRoutes)
    expect(result).toEqual([])
  })

  it('lazy=false 时应为每个路由生成 import 语句', () => {
    const cachedRoutes = createCachedRoutes([
      { key: 'home', componentName: 'Home', path: 'pages/Home' },
      { key: 'about', componentName: 'About', path: 'pages/About' }
    ])
    const result = generateReactImportList(false, cachedRoutes)

    expect(result).toHaveLength(2)
    expect(result[0]).toContain('import Home from')
    expect(result[0]).toContain("'./pages/Home'")
    expect(result[1]).toContain('import About from')
    expect(result[1]).toContain("'./pages/About'")
  })

  it('lazy=true 时有非 router lazy 路由应返回 lazy/Suspense import', () => {
    const cachedRoutes = createCachedRoutes([
      { key: 'home', componentName: 'Home', path: 'pages/Home' }
    ])
    const result = generateReactImportList(true, cachedRoutes)
    expect(result).toHaveLength(1)
    expect(result[0]).toContain('lazy')
    expect(result[0]).toContain('Suspense')
  })

  it('lazy=false 时跳过 lazyMode=router 的路由（不生成同步 import）', () => {
    const cachedRoutes = createCachedRoutes([
      { key: 'home', componentName: 'Home', path: 'pages/Home' }
    ])
    cachedRoutes.get('home')!.lazyMode = 'router'
    const result = generateReactImportList(false, cachedRoutes)
    expect(result).toEqual([])
  })

  it('lazy=true 时全部为 router lazy 路由则不返回 react import', () => {
    const cachedRoutes = createCachedRoutes([
      { key: 'home', componentName: 'Home', path: 'pages/Home' }
    ])
    cachedRoutes.get('home')!.lazyMode = 'router'
    const result = generateReactImportList(true, cachedRoutes)
    expect(result).toEqual([])
  })

  it('lazy=true 混合场景：router lazy + 普通 lazy 路由', () => {
    const cachedRoutes = createCachedRoutes([
      { key: 'home', componentName: 'Home', path: 'pages/Home' },
      { key: 'about', componentName: 'About', path: 'pages/About' }
    ])
    cachedRoutes.get('home')!.lazyMode = 'router'
    const result = generateReactImportList(true, cachedRoutes)
    expect(result).toEqual(["import { lazy, Suspense } from 'react'"])
  })
})

describe('core/templates - generateReactComponentList', () => {
  it('lazy=false 时应返回空数组', () => {
    const cachedRoutes = createCachedRoutes([
      { key: 'home', componentName: 'Home', path: 'pages/Home' }
    ])
    const result = generateReactComponentList(false, cachedRoutes)
    expect(result).toEqual([])
  })

  it('lazy=true 且无路由时应返回空数组', () => {
    const cachedRoutes = createCachedRoutes([])
    const result = generateReactComponentList(true, cachedRoutes)
    expect(result).toEqual([])
  })

  it('lazy=true 时应为每个路由生成 lazy 组件定义', () => {
    const cachedRoutes = createCachedRoutes([
      { key: 'home', componentName: 'Home', path: 'pages/Home' },
      { key: 'about', componentName: 'About', path: 'pages/About' }
    ])
    const result = generateReactComponentList(true, cachedRoutes)

    expect(result).toHaveLength(2)
    expect(result[0]).toContain('const Home = lazy')
    expect(result[0]).toContain("import('./pages/Home')")
    expect(result[1]).toContain('const About = lazy')
    expect(result[1]).toContain("import('./pages/About')")
  })

  it('lazy=true 时跳过 lazyMode=router 的路由（不生成 React.lazy 声明）', () => {
    const cachedRoutes = createCachedRoutes([
      { key: 'home', componentName: 'Home', path: 'pages/Home' },
      { key: 'about', componentName: 'About', path: 'pages/About' }
    ])
    cachedRoutes.get('home')!.lazyMode = 'router'
    const result = generateReactComponentList(true, cachedRoutes)

    expect(result).toHaveLength(1)
    expect(result[0]).toContain('const About = lazy')
    expect(result[0]).not.toContain('Home')
  })
})

describe('core/templates - generateVueImportList', () => {
  it('lazy=true 时应返回空数组', () => {
    const cachedRoutes = createCachedRoutes([
      { key: 'home', componentName: 'Home', path: 'views/Home' }
    ])
    const result = generateVueImportList(true, cachedRoutes)
    expect(result).toEqual([])
  })

  it('lazy=false 且无路由时应返回空数组', () => {
    const cachedRoutes = createCachedRoutes([])
    const result = generateVueImportList(false, cachedRoutes)
    expect(result).toEqual([])
  })

  it('lazy=false 时应为每个路由生成 import 语句', () => {
    const cachedRoutes = createCachedRoutes([
      { key: 'home', componentName: 'Home', path: 'views/Home' },
      { key: 'about', componentName: 'About', path: 'views/About' }
    ])
    const result = generateVueImportList(false, cachedRoutes)

    expect(result).toHaveLength(2)
    expect(result[0]).toContain('import Home from')
    expect(result[0]).toContain("'./views/Home'")
    expect(result[1]).toContain('import About from')
    expect(result[1]).toContain("'./views/About'")
  })
})

describe('core/templates - generateReactTemplate', () => {
  const routes = [
    { path: '/', element: 'Home' },
    { path: '/about', element: 'About' }
  ]

  it('isTs=true 时应包含 TypeScript 类型声明', () => {
    const template = generateReactTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: true,
      lazy: false
    })

    expect(template).toContain('Auto-generated by onoxm-auto-router')
    expect(template).toContain(
      "import type { RouteObject } from 'react-router'"
    )
    expect(template).toContain('PageConfig')
    expect(template).toContain('export const defineConfig')
    expect(template).toContain('routes: RouteObject[]')
  })

  it('isTs=false 时不应包含 TypeScript 特定内容', () => {
    const template = generateReactTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: false,
      lazy: false
    })

    expect(template).toContain('Auto-generated by onoxm-auto-router')
    expect(template).not.toContain('import type { RouteObject }')
    expect(template).not.toContain('PageConfig')
    expect(template).not.toContain('RouteObject[]')
    expect(template).toContain('export const routes =')
  })

  it('有 import 列表时应正确拼接到模板中', () => {
    const importList = ["import Home from './pages/Home'"]
    const template = generateReactTemplate({
      routes,
      importList,
      componentList: [],
      isTs: false,
      lazy: false
    })

    expect(template).toContain("import Home from './pages/Home'")
  })

  it('有 component 列表时应在 routes 声明前插入', () => {
    const componentList = ["const Home = lazy(() => import('pages/Home'))"]
    const template = generateReactTemplate({
      routes,
      importList: [],
      componentList,
      isTs: false,
      lazy: false
    })

    expect(template).toContain('const Home = lazy')
  })

  it('空 component 列表时不应插入空行', () => {
    const templateWithComponents = generateReactTemplate({
      routes,
      importList: [],
      componentList: ["const Home = lazy(() => import('pages/Home'))"],
      isTs: false,
      lazy: false
    })
    const templateWithoutComponents = generateReactTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: false,
      lazy: false
    })

    expect(templateWithComponents).not.toBe(templateWithoutComponents)
  })

  it('生成的路由数据应与输入一致', () => {
    const template = generateReactTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: false,
      lazy: false
    })
    const jsonStart = template.indexOf('[')
    const jsonEnd = template.lastIndexOf(']') + 1
    const routesStr = template.substring(jsonStart, jsonEnd)

    expect(routesStr).toContain('path: "/"')
    expect(routesStr).toContain('element: "Home"')
    expect(routesStr).toContain('path: "/about"')
    expect(routesStr).toContain('element: "About"')
  })
})

describe('core/templates - generateVueTemplate', () => {
  const routes = [
    { path: '/', component: 'Home' },
    { path: '/about', component: 'About' }
  ]

  it('isTs=true 时应包含 TypeScript 类型声明', () => {
    const template = generateVueTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: true,
      lazy: false
    })

    expect(template).toContain('Auto-generated by onoxm-auto-router')
    expect(template).toContain(
      "import type { RouteRecordRaw } from 'vue-router'"
    )
    expect(template).toContain('PageConfig')
    expect(template).toContain('export const defineConfig')
    expect(template).toContain('routes: RouteRecordRaw[]')
  })

  it('isTs=false 时不应包含 TypeScript 特定内容', () => {
    const template = generateVueTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: false,
      lazy: false
    })

    expect(template).toContain('Auto-generated by onoxm-auto-router')
    expect(template).not.toContain('import type { RouteRecordRaw }')
    expect(template).not.toContain('PageConfig')
    expect(template).not.toContain('RouteRecordRaw[]')
  })

  it('lazy=false + isTs=true 时应包含静态 import', () => {
    const importList = ["import Home from './views/Home'"]
    const template = generateVueTemplate({
      routes,
      importList,
      componentList: [],
      isTs: true,
      lazy: false
    })

    expect(template).toContain("import Home from './views/Home'")
  })

  it('lazy=true + isTs=true 时不应包含静态 import', () => {
    const importList = ["import Home from './views/Home'"]
    const template = generateVueTemplate({
      routes,
      importList,
      componentList: [],
      isTs: true,
      lazy: true
    })

    expect(template).not.toContain("import Home from './views/Home'")
  })

  it('lazy=false + isTs=false 时 import 后应有换行', () => {
    const importList = ["import Home from './views/Home'"]
    const template = generateVueTemplate({
      routes,
      importList,
      componentList: [],
      isTs: false,
      lazy: false
    })

    expect(template).toContain("import Home from './views/Home'\n")
  })

  it('生成的路由数据应与输入一致', () => {
    const template = generateVueTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: false,
      lazy: false
    })
    const jsonStart = template.indexOf('[')
    const jsonEnd = template.lastIndexOf(']') + 1
    const routesStr = template.substring(jsonStart, jsonEnd)

    expect(routesStr).toContain('path: "/"')
    expect(routesStr).toContain('component: "Home"')
    expect(routesStr).toContain('path: "/about"')
    expect(routesStr).toContain('component: "About"')
  })
})

describe('core/generator - formatReactTemplate', () => {
  it('lazy=false 时应替换占位符为普通组件', () => {
    const cachedRoutes = createCachedRoutes([
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'pages/Home' }
    ])
    const cachedFunctions = new Map<string, string>()

    const temp = `export const routes = [
  { path: '/', element: '__ROUTE_HOME__' }
]`

    const result = formatReactTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      false
    )

    expect(result).toContain('<Home />')
    expect(result).not.toContain('__ROUTE_HOME__')
  })

  it('lazy=true 时应替换占位符为 Suspense 包裹的 lazy 组件', () => {
    const cachedRoutes = createCachedRoutes([
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'pages/Home' }
    ])
    const cachedFunctions = new Map<string, string>()

    const temp = `export const routes = [
  { path: '/', element: '__ROUTE_HOME__' }
]`

    const result = formatReactTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      true
    )

    expect(result).toContain('<Suspense><Home /></Suspense>')
    expect(result).not.toContain('__ROUTE_HOME__')
  })

  it('应正确替换多个路由占位符', () => {
    const cachedRoutes = createCachedRoutes([
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'pages/Home' },
      { key: '__ROUTE_ABOUT__', componentName: 'About', path: 'pages/About' }
    ])
    const cachedFunctions = new Map<string, string>()

    const temp = `[
  { path: '/', element: '__ROUTE_HOME__' },
  { path: '/about', element: '__ROUTE_ABOUT__' }
]`

    const result = formatReactTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      false
    )

    expect(result).toContain('<Home />')
    expect(result).toContain('<About />')
    expect(result).not.toContain('__ROUTE_HOME__')
    expect(result).not.toContain('__ROUTE_ABOUT__')
  })

  it('应支持 cachedFunctions 中的自定义函数替换', () => {
    const cachedRoutes = new Map<string, CachedRoute>()
    const cachedFunctions = new Map<string, string>([
      ['__FUNC_HEADER__', '(props) => props.children']
    ])

    const temp = `{ path: '/', element: __FUNC_HEADER__ }`

    const result = formatReactTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      false
    )

    expect(result).toContain('(props) => props.children')
    expect(result).not.toContain('__FUNC_HEADER__')
  })

  it('应同时处理路由占位符和函数占位符', () => {
    const cachedRoutes = createCachedRoutes([
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'pages/Home' }
    ])
    const cachedFunctions = new Map<string, string>([
      ['__WRAPPER__', 'Layout({ children })']
    ])

    const temp = `{ path: '/', element: '__ROUTE_HOME__', wrapper: __WRAPPER__ }`

    const result = formatReactTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      false
    )

    expect(result).toContain('<Home />')
    expect(result).toContain('Layout({ children })')
  })

  it('空模板应原样返回', () => {
    const cachedRoutes = new Map<string, CachedRoute>()
    const cachedFunctions = new Map<string, string>()
    const temp = '{}'
    const result = formatReactTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      false
    )

    expect(result).toBe('{}')
  })

  it('词边界：短 key 不应误匹配更长的标识符', () => {
    const cachedRoutes = new Map<string, CachedRoute>()
    const cachedFunctions = new Map<string, string>([
      ['format', 'replacementFn']
    ])

    const temp = `{ a: format, b: formatDate }`

    const result = formatReactTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      false
    )

    expect(result).toContain('replacementFn')
    expect(result).toContain('formatDate')
    expect(result).not.toMatch(/replacementFnDate/)
  })

  it('词边界：key 前缀为其他标识符子串时不应误匹配', () => {
    const cachedRoutes = new Map<string, CachedRoute>()
    const cachedFunctions = new Map<string, string>([['action', 'doAction']])

    const temp = `{ x: action, y: transaction }`

    const result = formatReactTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      false
    )

    expect(result).toContain('doAction')
    expect(result).toContain('transaction')
    expect(result).not.toMatch(/dotransaction/)
  })

  it('词边界：以非单词字符结尾的 key（如组件 key）仍应正常匹配', () => {
    const cachedRoutes = new Map<string, CachedRoute>()
    const cachedFunctions = new Map<string, string>([
      ['element(/src/pages/foo)', 'replacedElement']
    ])

    const temp = `{ path: '/', element: element(/src/pages/foo) }`

    const result = formatReactTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      false
    )

    expect(result).toContain('replacedElement')
    expect(result).not.toContain('element(/src/pages/foo)')
  })
})

describe('core/generator - formatVueTemplate', () => {
  it('lazy=false 时应替换为组件名称', () => {
    const cachedRoutes = createCachedRoutes([
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'views/Home' }
    ])
    const cachedFunctions = new Map<string, string>()

    const temp = `{ path: '/', component: '__ROUTE_HOME__' }`

    const result = formatVueTemplate(temp, cachedRoutes, cachedFunctions, false)

    expect(result).toContain('Home')
    expect(result).not.toContain('__ROUTE_HOME__')
  })

  it('lazy=true 时应替换为动态 import 语句', () => {
    const cachedRoutes = createCachedRoutes([
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'views/Home' }
    ])
    const cachedFunctions = new Map<string, string>()

    const temp = `{ path: '/', component: '__ROUTE_HOME__' }`

    const result = formatVueTemplate(temp, cachedRoutes, cachedFunctions, true)

    expect(result).toContain("() => import('./views/Home')")
    expect(result).not.toContain('__ROUTE_HOME__')
  })

  it('应正确替换多个 Vue 路由占位符', () => {
    const cachedRoutes = createCachedRoutes([
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'views/Home' },
      { key: '__ROUTE_ABOUT__', componentName: 'About', path: 'views/About' }
    ])
    const cachedFunctions = new Map<string, string>()

    const temp = `[
  { path: '/', component: '__ROUTE_HOME__' },
  { path: '/about', component: '__ROUTE_ABOUT__' }
]`

    const result = formatVueTemplate(temp, cachedRoutes, cachedFunctions, false)

    expect(result).toContain('Home')
    expect(result).toContain('About')
    expect(result).not.toContain('__ROUTE_HOME__')
    expect(result).not.toContain('__ROUTE_ABOUT__')
  })

  it('Vue 模板也应支持 cachedFunctions 替换', () => {
    const cachedRoutes = new Map<string, CachedRoute>()
    const cachedFunctions = new Map<string, string>([
      ['__META__', "{ title: 'Home' }"]
    ])

    const temp = `{ path: '/', meta: __META__ }`
    const result = formatVueTemplate(temp, cachedRoutes, cachedFunctions, false)

    expect(result).toContain("title: 'Home'")
  })

  it('Vue lazy 模式与 eager 模式输出不同', () => {
    const cachedRoutes = createCachedRoutes([
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'views/Home' }
    ])
    const cachedFunctions = new Map<string, string>()
    const temp = `{ path: '/', component: '__ROUTE_HOME__' }`

    const lazyResult = formatVueTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      true
    )
    const eagerResult = formatVueTemplate(
      temp,
      cachedRoutes,
      cachedFunctions,
      false
    )

    expect(lazyResult).not.toBe(eagerResult)
    expect(lazyResult).toContain('import')
    expect(eagerResult).not.toContain('import')
  })
})

describe('core/templates - React 端到端完整场景', () => {
  it('完整流程：从路由数据到最终格式化字符串', () => {
    const routeList = [
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'pages/Home' },
      { key: '__ROUTE_ABOUT__', componentName: 'About', path: 'pages/About' }
    ]
    const cachedRoutes = createCachedRoutes(routeList)
    const cachedFunctions = new Map<string, string>()

    const routes = [
      { path: '/', element: '__ROUTE_HOME__' },
      { path: '/about', element: '__ROUTE_ABOUT__' }
    ]

    const importList = generateReactImportList(true, cachedRoutes)
    const componentList = generateReactComponentList(true, cachedRoutes)

    const template = generateReactTemplate({
      routes,
      importList,
      componentList,
      isTs: true,
      lazy: true
    })

    expect(template).toContain("import { lazy, Suspense } from 'react'")
    expect(template).toContain('const Home = lazy')
    expect(template).toContain('const About = lazy')
    expect(template).toContain('PageConfig')
    expect(template).toContain('RouteObject[]')

    const finalResult = formatReactTemplate(
      template,
      cachedRoutes,
      cachedFunctions,
      true
    )

    expect(finalResult).toContain('<Suspense><Home /></Suspense>')
    expect(finalResult).toContain('<Suspense><About /></Suspense>')
    expect(finalResult).not.toContain('__ROUTE_HOME__')
    expect(finalResult).not.toContain('__ROUTE_ABOUT__')
  })
})

describe('core/templates - Vue 端到端完整场景', () => {
  it('完整流程：从路由数据到最终格式化字符串（lazy 模式）', () => {
    const routeList = [
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'views/Home' },
      { key: '__ROUTE_ABOUT__', componentName: 'About', path: 'views/About' }
    ]
    const cachedRoutes = createCachedRoutes(routeList)
    const cachedFunctions = new Map<string, string>()

    const routes = [
      { path: '/', component: '__ROUTE_HOME__' },
      { path: '/about', component: '__ROUTE_ABOUT__' }
    ]

    const importList = generateVueImportList(true, cachedRoutes)
    const template = generateVueTemplate({
      routes,
      importList,
      componentList: [],
      isTs: true,
      lazy: true
    })

    expect(template).toContain(
      "import type { RouteRecordRaw } from 'vue-router'"
    )
    expect(template).toContain('PageConfig')
    expect(template).not.toContain("import Home from './views/Home'")

    const finalResult = formatVueTemplate(
      template,
      cachedRoutes,
      cachedFunctions,
      true
    )

    expect(finalResult).toContain("() => import('./views/Home')")
    expect(finalResult).toContain("() => import('./views/About')")
    expect(finalResult).not.toContain('__ROUTE_HOME__')
    expect(finalResult).not.toContain('__ROUTE_ABOUT__')
  })

  it('完整流程：从路由数据到最终格式化字符串（eager 模式）', () => {
    const routeList = [
      { key: '__ROUTE_HOME__', componentName: 'Home', path: 'views/Home' }
    ]
    const cachedRoutes = createCachedRoutes(routeList)
    const cachedFunctions = new Map<string, string>()

    const routes = [{ path: '/', component: '__ROUTE_HOME__' }]

    const importList = generateVueImportList(false, cachedRoutes)
    const template = generateVueTemplate({
      routes,
      importList,
      componentList: [],
      isTs: true,
      lazy: false
    })

    expect(template).toContain("import Home from './views/Home'")

    const finalResult = formatVueTemplate(
      template,
      cachedRoutes,
      cachedFunctions,
      false
    )

    expect(finalResult).toContain('Home')
    expect(finalResult).not.toContain('__ROUTE_HOME__')
  })
})

describe('core/templates - renderConfigImports', () => {
  it('应渲染单个默认导入', () => {
    const configImports = new Map<string, ConfigImport>()
    configImports.set('./pages/utils:default:util', {
      name: 'util',
      source: './pages/utils',
      kind: 'default'
    })

    const result = renderConfigImports(configImports)

    expect(result).toHaveLength(1)
    expect(result[0]).toBe("import util from './pages/utils'")
  })

  it('应渲染单个命名导入', () => {
    const configImports = new Map<string, ConfigImport>()
    configImports.set('./pages/utils:named:myAction', {
      name: 'myAction',
      source: './pages/utils',
      kind: 'named'
    })

    const result = renderConfigImports(configImports)

    expect(result).toHaveLength(1)
    expect(result[0]).toBe("import { myAction } from './pages/utils'")
  })

  it('应渲染单个命名空间导入', () => {
    const configImports = new Map<string, ConfigImport>()
    configImports.set('./pages/utils:namespace:utils', {
      name: 'utils',
      source: './pages/utils',
      kind: 'namespace'
    })

    const result = renderConfigImports(configImports)

    expect(result).toHaveLength(1)
    expect(result[0]).toBe("import * as utils from './pages/utils'")
  })

  it('应将同 source 下的默认导入和命名导入合并为一行', () => {
    const configImports = new Map<string, ConfigImport>()
    configImports.set('./pages/utils:default:defaultExport', {
      name: 'defaultExport',
      source: './pages/utils',
      kind: 'default'
    })
    configImports.set('./pages/utils:named:namedExport', {
      name: 'namedExport',
      source: './pages/utils',
      kind: 'named'
    })

    const result = renderConfigImports(configImports)

    expect(result).toHaveLength(1)
    expect(result[0]).toBe(
      "import defaultExport, { namedExport } from './pages/utils'"
    )
  })

  it('应将同 source 下的多个命名导入合并到一个 import 语句中', () => {
    const configImports = new Map<string, ConfigImport>()
    configImports.set('./pages/utils:named:action1', {
      name: 'action1',
      source: './pages/utils',
      kind: 'named'
    })
    configImports.set('./pages/utils:named:action2', {
      name: 'action2',
      source: './pages/utils',
      kind: 'named'
    })

    const result = renderConfigImports(configImports)

    expect(result).toHaveLength(1)
    expect(result[0]).toContain('action1')
    expect(result[0]).toContain('action2')
    expect(result[0]).toContain('./pages/utils')
  })

  it('应为不同 source 生成独立 import 语句', () => {
    const configImports = new Map<string, ConfigImport>()
    configImports.set('./pages/about/utils:default:aboutUtil', {
      name: 'aboutUtil',
      source: './pages/about/utils',
      kind: 'default'
    })
    configImports.set('./pages/contact/utils:default:contactUtil', {
      name: 'contactUtil',
      source: './pages/contact/utils',
      kind: 'default'
    })

    const result = renderConfigImports(configImports)

    expect(result).toHaveLength(2)
    const hasAbout = result.some(r => r.includes('./pages/about/utils'))
    const hasContact = result.some(r => r.includes('./pages/contact/utils'))
    expect(hasAbout).toBe(true)
    expect(hasContact).toBe(true)
  })

  it('应正确处理带别名 (exported) 的导入', () => {
    const configImports = new Map<string, ConfigImport>()
    configImports.set('./pages/utils:named:localName', {
      name: 'localName',
      source: './pages/utils',
      kind: 'named',
      exported: 'originalName'
    })

    const result = renderConfigImports(configImports)

    expect(result[0]).toBe(
      "import { originalName as localName } from './pages/utils'"
    )
  })

  it('处理空 Map 应返回空数组', () => {
    const configImports = new Map<string, ConfigImport>()
    const result = renderConfigImports(configImports)
    expect(result).toEqual([])
  })

  it('命名空间导入应与默认导入/命名导入分开', () => {
    const configImports = new Map<string, ConfigImport>()
    configImports.set('./pages/utils:namespace:utils', {
      name: 'utils',
      source: './pages/utils',
      kind: 'namespace'
    })
    configImports.set('./pages/utils:default:defaultFunc', {
      name: 'defaultFunc',
      source: './pages/utils',
      kind: 'default'
    })

    const result = renderConfigImports(configImports)

    expect(result.length).toBeGreaterThanOrEqual(2)
    expect(result.some(r => r.includes('* as utils')))
    expect(result.some(r => r.includes('defaultFunc')))
  })
})

describe('core/templates - generateReactTemplate with configImports 集成', () => {
  it('React 模板应正确包含 configImports 生成的 import 语句', () => {
    const routes = [{ path: '/', element: 'Home' }]

    const configImports = new Map<string, ConfigImport>()
    configImports.set('./pages/utils:named:myAction', {
      name: 'myAction',
      source: './pages/utils',
      kind: 'named'
    })

    const template = generateReactTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: true,
      lazy: false,
      configImports
    })

    expect(template).toContain("import { myAction } from './pages/utils'")
    expect(template).toContain('PageConfig')
    expect(template).toContain('defineConfig')
  })

  it('React 模板处理空 configImports 不应出错', () => {
    const routes = [{ path: '/', element: 'Home' }]
    const emptyImports = new Map<string, ConfigImport>()

    const template = generateReactTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: true,
      lazy: false,
      configImports: emptyImports
    })

    expect(template).toContain('RouteObject')
    expect(template).toContain('defineConfig')
  })
})

describe('core/templates - generateVueTemplate with configImports 集成', () => {
  it('Vue 模板应正确包含 configImports 生成的 import 语句', () => {
    const routes = [{ path: '/', component: 'Home' }]

    const configImports = new Map<string, ConfigImport>()
    configImports.set('./pages/utils:named:myAction', {
      name: 'myAction',
      source: './pages/utils',
      kind: 'named'
    })

    const template = generateVueTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: true,
      lazy: false,
      configImports
    })

    expect(template).toContain("import { myAction } from './pages/utils'")
    expect(template).toContain('PageConfig')
    expect(template).toContain('RouteRecordRaw')
  })

  it('Vue 模板处理空 configImports 不应出错', () => {
    const routes = [{ path: '/', component: 'Home' }]
    const emptyImports = new Map<string, ConfigImport>()

    const template = generateVueTemplate({
      routes,
      importList: [],
      componentList: [],
      isTs: true,
      lazy: false,
      configImports: emptyImports
    })

    expect(template).toContain('RouteRecordRaw')
    expect(template).toContain('defineConfig')
  })
})

describe('core/templates - __layout__ 布局组件 import 通道', () => {
  // 布局文件在扫描阶段与普通页面一样登记进 cachedRoutes，因此 import / lazy 声明天然
  // 覆盖它。这组用例把该前提钉死：roadmap 曾假设布局「不在 cachedRoutes 的常规路径里，
  // 需要单独通道」—— 若将来真把它移出缓存，这里会变红，提醒补上导入通道。
  const layout = {
    key: 'element(../pages/order/__layout__.tsx)',
    componentName: 'OrderLayout',
    path: '../pages/order/__layout__.tsx'
  }
  const index = {
    key: 'element(../pages/order/index.tsx)',
    componentName: 'OrderIndex',
    path: '../pages/order/index.tsx'
  }
  const routes = [
    {
      path: '/order',
      element: layout.key,
      children: [{ index: true, element: index.key }]
    }
  ]

  it('React eager：布局组件生成静态 import，容器 element 被替换为布局元素', () => {
    const cachedRoutes = createCachedRoutes([layout, index])
    const importList = generateReactImportList(false, cachedRoutes)
    expect(importList).toContain(
      "import OrderLayout from '../pages/order/__layout__.tsx'"
    )

    const template = generateReactTemplate({
      routes,
      importList,
      componentList: [],
      isTs: false,
      lazy: false
    })
    const out = formatReactTemplate(
      template,
      cachedRoutes,
      new Map<string, string>(),
      false
    )

    expect(out).toContain('<OrderLayout />')
    expect(out).toContain('<OrderIndex />')
    expect(out).not.toContain(layout.key)
  })

  it('React lazy：布局组件生成 lazy 声明与 Suspense 元素', () => {
    const cachedRoutes = createCachedRoutes([layout, index])
    const componentList = generateReactComponentList(true, cachedRoutes)
    expect(componentList).toContain(
      "const OrderLayout = lazy(() => import('../pages/order/__layout__.tsx'))"
    )

    const template = generateReactTemplate({
      routes,
      importList: generateReactImportList(true, cachedRoutes),
      componentList,
      isTs: false,
      lazy: true
    })
    const out = formatReactTemplate(
      template,
      cachedRoutes,
      new Map<string, string>(),
      true
    )

    expect(out).toContain('<Suspense><OrderLayout /></Suspense>')
  })

  it('Vue eager：布局组件生成静态 import 并被替换为组件标识符', () => {
    const vueLayout = {
      key: 'component(../views/order/__layout__.vue)',
      componentName: 'OrderLayout',
      path: '../views/order/__layout__.vue'
    }
    const cachedRoutes = createCachedRoutes([vueLayout])
    const importList = generateVueImportList(false, cachedRoutes)
    expect(importList).toContain(
      "import OrderLayout from '../views/order/__layout__.vue'"
    )

    const template = generateVueTemplate({
      routes: [{ path: '/order', component: vueLayout.key }],
      importList,
      componentList: [],
      isTs: false,
      lazy: false
    })
    const out = formatVueTemplate(
      template,
      cachedRoutes,
      new Map<string, string>(),
      false
    )

    expect(out).toContain('component: OrderLayout')
  })
})
