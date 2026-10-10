/**
 * 生成路由文件内嵌的 PageConfig 类型文本 —— 唯一维护点
 * @description 同一段类型文本有两处消费，各写一份必然漂移（P3-9 已核过 README 里那几份）：
 *              1) `core/templates.ts` 把它嵌进生成的路由文件 —— 用户写 `xxx.config.ts`
 *                 时由编辑器提示的类型；
 *              2) `scripts/dts-postprocess.ts` 用它渲染随包发布的 `dist/src/virtual.d.ts`
 *                 —— 解析 `virtual:onoxm-auto-router/{react|vue}` 时 TS 看到的类型。
 *              因此这里作为唯一来源：模板直接引用，`virtual.d.ts` 由构建脚本渲染；
 *              仓库内的 `src/virtual.d.ts` 作为**镜像**保留（供未构建时 tsc / IDE 使用），
 *              由 packages/test 的一条用例断言「镜像与渲染产物在同一道后处理下完全一致」。
 *
 *              本文件刻意不 import 任何东西：`vite.config.ts` 的 afterBuild 要能廉价地取到它。
 */

/** React 侧：配置字段继承自 React Router 的 `RouteObject` */
export const REACT_PAGE_CONFIG_TYPE = `type PageConfig = Partial<
  Omit<RouteObject, 'Component' | 'element' | 'children' | 'lazy'> & {
    /**
     * @deprecated \`'wrap'\` is superseded by a directory-level \`__layout__\`
     * file (\`__layout__.tsx\` / \`__layout__.vue\`). It keeps working unchanged
     * in 0.11.x–0.12.x and is planned for removal after 0.12.0. \`'single'\` is still valid.
     */
    type?: 'single' | 'wrap'
  }
>`

/** Vue 侧：配置字段继承自 vue-router 的 `RouteRecordRaw` */
export const VUE_PAGE_CONFIG_TYPE = `type PageConfig = Partial<
  Omit<RouteRecordRaw, 'component' | 'children'> & {
    /**
     * @deprecated \`'wrap'\` is superseded by a directory-level \`__layout__\`
     * file (\`__layout__.tsx\` / \`__layout__.vue\`). It keeps working unchanged
     * in 0.11.x–0.12.x and is planned for removal after 0.12.0. \`'single'\` is still valid.
     */
    type?: 'single' | 'wrap'
  }
>`

/** 生成文件里注入的 `defineConfig` 桩；React / Vue 共用（原先两份逐字相同） */
export const DEFINE_CONFIG = `export const defineConfig = (config: PageConfig) => config`
