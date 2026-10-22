---
'@onoxm/auto-router-preset-vue': minor
---

- 新增 **Vue 路由类型增强包**，导出可直接传给主插件 `preset` 配置项的函数（`preset: preset`），运行时零依赖、无副作用。
- 在路由元信息变化时把类型增强写到 `typesDir` 下的 `onoxm-auto-router.d.ts`（默认与 `vite-env.d.ts` 同目录，如 `src/`）。该目录本来就在 `tsconfig.include` 内，因此不需要额外的 `/// <reference path>` 引用。
- 模块增强 `vue-router` 的 `TypesConfig.RouteNamedMap`，对接官方的「类型化路由」：
  - 每条路由生成 `RouteRecordInfo<Name, Path, ParamRaw, ParamNormalized>`，自动启用 `RouterLink` / `useRoute` 等入口的路径与参数补全。
  - 对外路径语法 `[id]` 在生成件中转回 vue-router 的 `:id`；无参数路由使用 `Record<never, never>`。
- 只 `import type` 主包契约（`@onoxm/vite-plugin-auto-router/preset`），不引入主包运行时；`vue-router` 为可选 peer。
- 需与主包同批发布：`peerDependencies` 把主包锁在 `>=0.12.0 <1.0.0`。
