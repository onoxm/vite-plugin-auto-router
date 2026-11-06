# @onoxm/auto-router-preset-react

## 0.1.0

### Minor Changes

- c499c4a: - 新增 **React 路由类型增强包**，导出可直接传给主插件 `preset` 配置项的函数（`preset: preset`），运行时零依赖、无副作用。
  - 在路由元信息变化时把类型增强写到 `typesDir` 下的 `onoxm-auto-router.d.ts`（默认与 `vite-env.d.ts` 同目录，如 `src/`）。该目录本来就在 `tsconfig.include` 内，因此不需要额外的 `/// <reference path>` 引用。
  - 模块增强 `@onoxm/auto-router-preset-react` 的 `RouteRegistry`：
    - `paths`：所有可导航路径的联合类型，动态段用模板字面量（如 `` `/order/${string}` ``）。
    - `patterns`：路径模式 → 参数名 → 参数类型。
    - `names`：路由名联合类型。
    - 生成件尚未产出时退化为宽类型，消费方不会报错，只是暂时没有补全。
  - 只 `import type` 主包契约（`@onoxm/vite-plugin-auto-router/preset`），不引入主包运行时；`react-router` 为可选 peer。
  - 新增**运行时子路径 `@onoxm/auto-router-preset-react/navigation`**：导出类型安全的 `Link`、`Navigate` 与 `useNavigate`。
    - `to` 支持路径字符串、`{ path, params }`、`{ name, params }` 与原生 `{ pathname, search, hash }`；`params` 的键由 `RouteRegistry.patterns` 推导。
    - 字符串形态会补全**静态路径**（如 `/`、`/about`、`/lib`），同时保留任意字符串分支（外部链接、运行时拼出来的地址）；带 `[id]` 的路径不参与字符串补全，避免引导出无法匹配的字面量。
    - 对象形态在运行时会经 `resolveTarget` 编译成字符串（动态段 URL 编码、支持 `query` / `hash`），再交给 react-router 原生组件；`useNavigate` 保留 `(delta: number)` 重载。
    - `Link` 直接基于原生 `NavLink` 渲染，`end`、`caseSensitive`、`className` / `style` 函数、`children` 渲染函数以及 `active` class / `aria-current` 行为全部保留，不单独导出 `NavLink`。
    - `Navigate` 用于声明式重定向，`replace` / `state` / `relative` 原样透传，同样支持 `[id]` 模式与路由名换算。
    - 运行时数据来自主包的 `virtual:onoxm-auto-router/meta` 虚拟模块，无需额外生成文件或配置。
    - 包根入口保持 Node 安全（只导出 `preset`），`react` / `react-router` 不会在 `vite.config.ts` 求值时被加载。
  - 版本独立演进：本包首个版本为 `0.1.0`，0.x 期间不与主包版本号对齐，到 `1.0` 后才与主包同步；`peerDependencies` 仍把主包锁在 `>=0.12.0 <1.0.0`。

### Patch Changes

- e9042d1: - 移除多余的 `vite` peer 依赖 —— 本包不注册 Vite 插件、不接触 Vite API，保留它只会给用户增加无谓的 peer 约束。
  - 补充中英文 README，说明用法、生成件位置与版本要求。
- Updated dependencies [58b2c37]
- Updated dependencies
  - @onoxm/vite-plugin-auto-router@0.12.0
