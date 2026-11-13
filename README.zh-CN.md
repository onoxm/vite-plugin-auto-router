# ono-auto-router

面向 Vite 的约定式路由：写页面，得到类型化的路由树。React（react-router）与 Vue（vue-router）共用同一套目录约定。

[English](./README.md) | 中文

📖 **完整文档：https://onoxm.github.io/vite-plugin-auto-router/**

## 包

| 包                                                                         | 说明                                                                       |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [`@onoxm/vite-plugin-auto-router`](packages/plugin/README.zh-CN.md)        | 插件本体：按 `src/pages` 构建路由树，以 `virtual:onoxm-auto-router/*` 提供 |
| [`@onoxm/auto-router-preset-react`](packages/preset-react/README.zh-CN.md) | 可选：React 侧类型化 `Link` / `Navigate` / `useNavigate` / `useParams`     |
| [`@onoxm/auto-router-preset-vue`](packages/preset-vue/README.zh-CN.md)     | 可选：Vue 侧同名 API，完整透传 `RouterLink` 的属性与插槽                   |

## 快速开始

```bash
pnpm add -D @onoxm/vite-plugin-auto-router
```

```ts
// vite.config.ts
import react from '@vitejs/plugin-react'
import autoRouter from '@onoxm/vite-plugin-auto-router/react'

export default defineConfig({
  plugins: [react(), autoRouter()]
})
```

`src/pages` 下的任何文件都是路由：`src/pages/index.tsx` → `/`，`src/pages/user/[id].tsx` → `/user/:id`。Vue 用法、目录布局与路由分组见[快速开始](https://onoxm.github.io/vite-plugin-auto-router/guide/getting-started)。

## 仓库结构

```
packages/
  plugin/          插件本体（发布）
  preset-react/    React 类型增强（发布）
  preset-vue/      Vue 类型增强（发布）
  test/            单元与集成测试
  ts-config/       共享 tsconfig 预设
apps/
  docs/            VitePress 文档站
  react-test/      React 手动验证项目
  react-js-test/   同上，JavaScript 版本
  vue-test/        Vue 手动验证项目
  vue-js-test/     同上，JavaScript 版本
docs/              内部工程文档
.changeset/        发布元数据
```

## 本地开发

需要 Node `^20.19.0 || >=22.12.0` 与 pnpm 9+。

```bash
pnpm install
pnpm test              # 单元与集成测试
pnpm typecheck         # 全包类型检查
pnpm build             # 全包构建
pnpm preflight         # fmt + typecheck + 覆盖率 + build，提交前跑
pnpm dev:react-test    # 启动验证项目（react-test / vue-test / *-js-test）
pnpm docs:dev          # 启动文档站
```

## 发布

发布由 [changesets](https://github.com/changesets/changesets) 驱动：

```bash
pnpm changeset         # 记录哪些包有变更、以什么级别升级
pnpm version-package   # 版本升级并重写 CHANGELOG.md
pnpm release           # 先跑 preflight，再发布到 npm
```

- 默认分支是 `master`，文档站只在 `master` 上部署。
- 两个增强包在 0.x 阶段独立演进，1.0 后与主包版本同步。

## License

[MIT](./LICENSE) © 2026 onoxm
