import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  cleanIsRoot,
  stripInternalFields
} from '../../../plugin/src/core/route-transforms'
import {
  getReactComponentInfoTemplates,
  getVueComponentInfoTemplates
} from '../../../plugin/src/core/templates'
import type { RouteObject } from '../../../plugin/src/core/routes-builder'

/**
 * 契约：复用率收敛后留下的「唯一实现点」不得被重新抄成多份。
 *
 * 这些收敛都是行为等价的（行为回归由既有用例负责），所以单靠行为断言发现不了
 * 「有人把删掉的那份又抄回去」—— 抄回去之后两份恰好一致，全部行为用例照样绿。
 * 这里把每个单点钉成源码级计数断言：重复书写 → 计数 >1 → 变红，提醒回到唯一
 * 实现处改。
 *
 * 计数断言依赖「目标文件确实被读到」，故先给一条防空集断言：文件改名 / 读错路径
 * 会让 all-match 计数恒为 0 而静默通过。
 */
describe('契约：复用率收敛的唯一实现点', () => {
  const coreDir = fileURLToPath(
    new URL('../../../plugin/src/core', import.meta.url)
  )
  const read = (file: string): string =>
    fs.readFileSync(path.join(coreDir, file), 'utf8')

  it('七个目标源文件确实被读到（防空集断言）', () => {
    for (const file of [
      'routes-builder.ts',
      'route-transforms.ts',
      'route-tree.ts',
      'templates.ts',
      'route-snapshot.ts',
      'generator.ts',
      'generate-routes-file.ts'
    ]) {
      expect(read(file).length).toBeGreaterThan(200)
    }
  })

  describe('R1｜组件存在性判定只写一处（routes-builder）', () => {
    it('config.checkComponentExists 只出现一次，且落在 entries 预计算的过滤器里', () => {
      const content = read('routes-builder.ts')

      // 布局收集与路由产出共用 entries；守卫若被抄回第二处，计数即为 2
      expect(content.match(/config\.checkComponentExists/g) ?? []).toHaveLength(
        1
      )
      expect(content).toMatch(
        /!config\.checkComponentExists\s*\|\|\s*Boolean\(\s*pagesComponent\[entry\.compPath\]/
      )
    })
  })

  describe('R2｜剥字段遍历只有一处实现（route-transforms）', () => {
    it('cleanIsRoot 与 stripInternalFields 都委派给同一次递归遍历', () => {
      const content = read('route-transforms.ts')

      // 唯一的字段删除语句 + 唯一的递归下钻
      expect(content.match(/delete rest\[/g) ?? []).toHaveLength(1)
      expect(
        content.match(/stripRouteFields\(child, fields\)/g) ?? []
      ).toHaveLength(1)

      // 两个导出各自只登记字段清单，遍历本身不重写
      expect(content).toMatch(
        /export const cleanIsRoot[\s\S]{0,120}?stripRouteFields\(route, IS_ROOT_FIELDS\)/
      )
      expect(content).toMatch(
        /export const stripInternalFields[\s\S]{0,120}?stripRouteFields\(route, INTERNAL_FIELDS\)/
      )
    })

    it('两个字段清单互不相同（对照，证明上一条断言有判别力）', () => {
      const route: RouteObject = {
        path: '/x',
        isRoot: true,
        type: 'wrap',
        groupChain: ['a'],
        layoutChain: [{ dir: '/a', component: 'L', config: {} }],
        isLayout: true
      }

      // cleanIsRoot：剥 isRoot / type，内部载体保留
      const rootCleaned = cleanIsRoot(route)
      expect(rootCleaned).not.toHaveProperty('isRoot')
      expect(rootCleaned).not.toHaveProperty('type')
      expect(rootCleaned).toHaveProperty('groupChain')
      expect(rootCleaned).toHaveProperty('isLayout')

      // stripInternalFields：剥三个内部载体，isRoot / type 保留
      const internalCleaned = stripInternalFields([route])[0]
      expect(internalCleaned).not.toHaveProperty('groupChain')
      expect(internalCleaned).not.toHaveProperty('layoutChain')
      expect(internalCleaned).not.toHaveProperty('isLayout')
      expect(internalCleaned).toHaveProperty('isRoot')
      expect(internalCleaned).toHaveProperty('type')
    })
  })

  describe('R3｜React / Vue 组件信息模板共用一套构造（templates）', () => {
    it('共用行各只写一处，两个模板都出自 createComponentInfoTemplates', () => {
      const content = read('templates.ts')

      // specifier 计算与静态 import 行：差异由注入承担，故各只该有一处
      expect(
        content.match(/toRelativeSpecifier\(relativePath\)/g) ?? []
      ).toHaveLength(1)
      expect(
        content.match(/buildImportStatement\(componentName, specifier\)/g) ?? []
      ).toHaveLength(1)

      expect(content).toMatch(
        /getReactComponentInfoTemplates = createComponentInfoTemplates\(/
      )
      expect(content).toMatch(
        /getVueComponentInfoTemplates = createComponentInfoTemplates\(/
      )
    })

    it('同一组件两框架的 import 行一致、占位符各异（对照）', () => {
      const react = getReactComponentInfoTemplates('HomePage', 'pages/HomePage')
      const vue = getVueComponentInfoTemplates('HomePage', 'pages/HomePage')

      // 共用行由同一实现产出 → 逐字相同
      expect(vue.import).toBe(react.import)
      // 差异只落在框架特有的占位符
      expect(react.component).toBe('<HomePage />')
      expect(vue.component).toBe('HomePage')
    })
  })

  describe('R4｜断言取组件来源只写一处（route-tree）', () => {
    it('兜底字面量与取来源 helper 均唯一', () => {
      const content = read('route-tree.ts')

      // 取来源的兜底写法只有一处
      expect(content.match(/'<unknown>'/g) ?? []).toHaveLength(1)
      // 两个断言各调用一次（定义处写作 `getRouteSource = (`，不计入）
      expect(
        content.match(/getRouteSource\([a-zA-Z]+, config\)/g) ?? []
      ).toHaveLength(2)
    })
  })

  describe('R5｜剥分组段 + 括号转冒号的两步变换只写一处（routes-builder）', () => {
    it('toRoutePath 是这对变换的唯一书写点', () => {
      const content = read('routes-builder.ts')

      expect(content.match(/replaceBracketsWithColon\(/g) ?? []).toHaveLength(1)
      expect(content.match(/stripGroupSegments\(/g) ?? []).toHaveLength(1)
      expect(content).toMatch(
        /const toRoutePath[\s\S]{0,120}?replaceBracketsWithColon\(\s*stripGroupSegments\(/
      )
    })
  })

  describe('R6｜路由树序列化只写一处（route-snapshot）', () => {
    it('三个同名同责函数都定义在且仅在 route-snapshot.ts', () => {
      const snapshot = read('route-snapshot.ts')
      const preview = read('preview.ts')

      // 这三个函数曾在 preview 与 devServer 的 transform 里各写一份，随路径解析演进必然漂移。
      // 归一到 route-snapshot 后，preview 只渲染、不再定义；抄回去会让这里的计数变成 2 / 1
      for (const fn of [
        'countRoutes',
        'isIndexRoute',
        'resolveComponentName'
      ]) {
        const pattern = new RegExp(`function ${fn}\\(`, 'g')
        expect(snapshot.match(pattern) ?? []).toHaveLength(1)
        expect(preview.match(pattern) ?? []).toHaveLength(0)
      }
    })

    it('tree 与 json 共用同一份快照构建（都调 buildRouteSnapshot）', () => {
      const preview = read('preview.ts')
      expect(preview.match(/buildRouteSnapshot\(/g) ?? []).toHaveLength(2)
    })
  })

  describe('R7｜两个生成入口的可选参数只声明一处（generator 的基接口）', () => {
    it('四个字段只在 GenerateRoutesCommonParams 里声明，两个入口各自继承它', () => {
      const generator = read('generator.ts')
      const template = read('generate-routes-file.ts')

      // 字段（含可选标记）在基接口各恰好一次；模板入口那份声明已删，不该再抄回来
      for (const field of [
        'incremental?: boolean',
        'changedFiles?: string[]',
        'log?: LogMode',
        'onCodeGenerated?: (code: string) => void'
      ]) {
        expect(generator.split(field)).toHaveLength(2)
        expect(template).not.toContain(field)
      }

      // 两个入口类型都继承同一基接口（对照：没有继承时字段就得各写一份）
      expect(generator).toMatch(
        /export interface GenerateRoutesParams extends GenerateRoutesCommonParams/
      )
      expect(template).toMatch(
        /export interface GenerateRoutesTemplateParams\s*\n?\s*extends GenerateRoutesCommonParams/
      )
    })
  })
})
