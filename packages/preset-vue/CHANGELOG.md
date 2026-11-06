# @onoxm/auto-router-preset-vue

## 0.1.0

### Minor Changes

- c499c4a: - 新增 **Vue 路由类型增强包**，导出可直接传给主插件 `preset` 配置项的函数（`preset: preset`），运行时零依赖、无副作用。
  - 在路由元信息变化时把类型增强写到 `typesDir` 下的 `onoxm-auto-router.d.ts`（默认与 `vite-env.d.ts` 同目录，如 `src/`）。该目录本来就在 `tsconfig.include` 内，因此不需要额外的 `/// <reference path>` 引用。
  - 模块增强 `vue-router` 的 `TypesConfig.RouteNamedMap`，对接官方的「类型化路由」：
    - 每条路由生成 `RouteRecordInfo<Name, Path, ParamRaw, ParamNormalized>`，自动启用 `RouterLink` / `useRoute` 等入口的路径与参数补全。
    - 对外路径语法 `[id]` 在生成件中转回 vue-router 的 `:id`；无参数路由使用 `Record<never, never>`。
  - 只 `import type` 主包契约（`@onoxm/vite-plugin-auto-router/preset`），不引入主包运行时；`vue-router` 为可选 peer。
  - 新增**运行时子路径 `@onoxm/auto-router-preset-vue/navigation`**：导出类型安全的 `Link` 与 `useNavigate`。
    - `Link` 是 `RouterLink` 的薄壳，只改写 `to`；其余 props、`v-slot` / `custom` 插槽、`replace` / `state` 等全部原样透传，不改变 vue-router 的原生体验。
    - 类型层面完整继承 `RouterLink` 的 props（`active-class`、`exact-active-class`、`aria-current-value`、`viewTransition` 等）与 `v-slot` 槽位属性（`isActive` / `isExactActive` / `href` / `navigate`），模板里与原生组件一样有补全与校验。
    - `to` 额外支持项目自己的 `[id]` 路径模式 + `params`（键由生成件推导，漏传会报错）；原生的字符串、`{ path }`、`{ name }` 写法照旧可用。
    - 与 React 侧的差异是刻意的：vue-router 原生支持 `{ name, params }`，因此不做额外编译；只有派生名（默认等于路径、运行时没有真实 name）经主包的 `virtual:onoxm-auto-router/meta` 换算成具体路径，显式 name 原样交给原生解析。
    - `useNavigate` 包装 `router.push`，并保留 `(delta: number)` 重载（对应 `router.go`）。
    - 包根入口保持 Node 安全（只导出 `preset`），`vue` / `vue-router` 不会在 `vite.config.ts` 求值时被加载。
  - 版本独立演进：本包首个版本为 `0.1.0`，0.x 期间不与主包版本号对齐，到 `1.0` 后才与主包同步；`peerDependencies` 仍把主包锁在 `>=0.12.0 <1.0.0`。

### Patch Changes

- e9042d1: - 移除多余的 `vite` peer 依赖 —— 本包不注册 Vite 插件、不接触 Vite API，保留它只会给用户增加无谓的 peer 约束。
  - `vue-router` peer 范围由 `^4.0.0` 收紧到 `^4.4.0` —— 类型化路由（`TypesConfig.RouteNamedMap`）从 4.4 起才可用，旧范围会让 4.0–4.3 用户装上后类型增强静默失效。
  - 补充中英文 README，说明用法、生成件位置与版本要求。
- Updated dependencies [58b2c37]
- Updated dependencies
  - @onoxm/vite-plugin-auto-router@0.12.0
